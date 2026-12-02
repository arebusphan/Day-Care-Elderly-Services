using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Text.Json;
using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.Services;
using DayCareElderlyService.Models.Data;
using DayCareElderlyService.Models.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.API.Controllers;

/// <summary>
/// Gia đình đánh giá dịch vụ theo tháng (góp ý GVHD). Phiếu v2 tham khảo mẫu khảo sát hài lòng của Bộ Y tế
/// (QĐ 3869/QĐ-BYT: thang 1–5, % đáp ứng mong đợi, có quay lại/giới thiệu) và CAHPS Nursing Home Family Survey
/// (chăm sóc cơ bản, nhân viên tôn trọng, thông tin & tham gia, vệ sinh/đồ dùng, điểm chung 0–10):
///   A–F: 16 câu chấm 1–5 (0 = không áp dụng; nhóm F Đưa đón chỉ khi cụ có đăng ký đưa đón được duyệt),
///   G: điểm chung 0–10, % đáp ứng mong đợi, có giới thiệu không; H: chấm sao + thẻ khen nhân viên; I: 2 câu ý kiến.
/// Mỗi tháng 1 phiếu / cụ / người nhà, sửa được trong tháng. Điểm chung ≤ 6 hoặc có câu 1–2 sao → báo quản lý.
/// </summary>
[ApiController]
[Route("api")]
public class ServiceFeedbackController : ControllerBase
{
    private const int StaffWindowDays = 30;
    private const int LowScore = 6;
    private const int LowAnswer = 2;
    private readonly AppDbContext _context;

    public ServiceFeedbackController(AppDbContext context)
    {
        _context = context;
    }

    // ───────── Bộ câu hỏi (nguồn duy nhất, FE vẽ form theo đây) ─────────

    public record QuestionDto(string Key, string Text);
    public record SectionDto(string Key, string Title, string? Hint, List<QuestionDto> Questions);

    private static readonly List<SectionDto> AllSections = new()
    {
        new("A", "Chăm sóc hằng ngày", null, new()
        {
            new("a1", "Bữa ăn hợp khẩu vị và chế độ bệnh của cụ"),
            new("a2", "Hỗ trợ vệ sinh cá nhân, đi vệ sinh"),
            new("a3", "Cho cụ uống thuốc đúng giờ, đúng liều"),
            new("a4", "Theo dõi sức khỏe (huyết áp, đường huyết…)"),
        }),
        new("B", "Hoạt động và tinh thần", null, new()
        {
            new("b1", "Hoạt động trong ngày phù hợp với sức khỏe của cụ"),
            new("b2", "Cụ vui vẻ, muốn đi trung tâm"),
        }),
        new("C", "Nhân viên", null, new()
        {
            new("c1", "Nhân viên tôn trọng, ân cần với cụ"),
            new("c2", "Nhân viên trả lời câu hỏi của gia đình rõ ràng"),
            new("c3", "Luôn có nhân viên khi cụ cần"),
        }),
        new("D", "Thông tin và liên lạc", null, new()
        {
            new("d1", "Nhật ký chăm sóc, ảnh và video được cập nhật đầy đủ"),
            new("d2", "Được báo ngay khi cụ có sự cố hoặc chỉ số bất thường"),
            new("d3", "Dễ liên hệ với trung tâm (chat, gọi Zalo)"),
        }),
        new("E", "Cơ sở vật chất và an toàn", null, new()
        {
            new("e1", "Khu sinh hoạt sạch sẽ, không mùi"),
            new("e2", "Môi trường an toàn, đồ dùng của cụ không thất lạc"),
        }),
        new("F", "Đưa đón", "Chỉ dành cho cụ có đăng ký đưa đón", new()
        {
            new("f1", "Đón và trả đúng giờ"),
            new("f2", "Bàn giao tại nhà an toàn, rõ ràng"),
        }),
    };

    /// <summary>Thẻ khen nhân viên</summary>
    public static readonly string[] StaffTags = { "Ân cần", "Chuyên nghiệp", "Kiên nhẫn", "Đúng giờ", "Giao tiếp tốt" };
    private static readonly string[] RecommendValues = { "Yes", "Maybe", "No" };

    // ───────── DTOs ─────────

    public class StaffRatingInput
    {
        [Range(1, int.MaxValue)] public int StaffId { get; set; }
        [Range(1, 5, ErrorMessage = "Số sao nhân viên phải từ 1 đến 5.")] public int Stars { get; set; }
        [StringLength(500, ErrorMessage = "Nhận xét nhân viên tối đa 500 ký tự.")] public string? Comment { get; set; }
        public List<string> Tags { get; set; } = new();
    }

    public class SaveFeedbackDto
    {
        [Range(1, int.MaxValue, ErrorMessage = "Vui lòng chọn người thân.")] public int ElderlyId { get; set; }
        /// <summary>Mã câu → 1..5, 0 = không áp dụng</summary>
        public Dictionary<string, int> Answers { get; set; } = new();
        [Required(ErrorMessage = "Vui lòng chấm điểm chung từ 0 đến 10.")]
        [Range(0, 10, ErrorMessage = "Điểm chung phải từ 0 đến 10.")] public int? OverallScore { get; set; }
        [Required(ErrorMessage = "Vui lòng chọn mức đáp ứng mong đợi.")]
        [Range(0, 100, ErrorMessage = "Mức đáp ứng mong đợi phải từ 0 đến 100%.")] public int? ExpectationPercent { get; set; }
        [Required(ErrorMessage = "Vui lòng cho biết gia đình có giới thiệu trung tâm không.")] public string? Recommend { get; set; }
        [StringLength(1000, ErrorMessage = "Mỗi ý kiến tối đa 1000 ký tự.")] public string? BestThing { get; set; }
        [StringLength(1000, ErrorMessage = "Mỗi ý kiến tối đa 1000 ký tự.")] public string? ImproveThing { get; set; }
        public List<StaffRatingInput> StaffRatings { get; set; } = new();
    }

    public class StaffCandidateDto
    {
        public int StaffId { get; set; }
        public string FullName { get; set; } = string.Empty;
        public string? Position { get; set; }
    }

    public class StaffRatingDto
    {
        public int StaffId { get; set; }
        public string StaffName { get; set; } = string.Empty;
        public int Stars { get; set; }
        public string? Comment { get; set; }
        public List<string> Tags { get; set; } = new();
    }

    public class FeedbackDto
    {
        public int FeedbackId { get; set; }
        public int ElderlyId { get; set; }
        public string ElderlyName { get; set; } = string.Empty;
        public string FamilyName { get; set; } = string.Empty;
        public string? RespondentRelation { get; set; }
        public string Month { get; set; } = string.Empty;
        /// <summary>true = phiếu kiểu cũ (5 tiêu chí), câu trả lời được quy đổi gần đúng</summary>
        public bool IsLegacy { get; set; }
        public Dictionary<string, int> Answers { get; set; } = new();
        public int OverallScore { get; set; }
        public int? ExpectationPercent { get; set; }
        public string? Recommend { get; set; }
        public string? BestThing { get; set; }
        public string? ImproveThing { get; set; }
        public string? Comment { get; set; }
        public bool IsLow { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime? UpdatedAt { get; set; }
        public List<StaffRatingDto> StaffRatings { get; set; } = new();
    }

    public class FamilyFeedbackPageDto
    {
        public string Month { get; set; } = string.Empty;
        /// <summary>Chỉ tháng hiện tại mới gửi / sửa được</summary>
        public bool Editable { get; set; }
        public string ElderlyName { get; set; } = string.Empty;
        public string? Relation { get; set; }
        public int DaysAttended { get; set; }
        public List<SectionDto> Sections { get; set; } = new();
        public string[] StaffTags { get; set; } = Array.Empty<string>();
        public FeedbackDto? Feedback { get; set; }
        public List<StaffCandidateDto> StaffCandidates { get; set; } = new();
    }

    public class QuestionSummaryDto
    {
        public string Key { get; set; } = string.Empty;
        public string Text { get; set; } = string.Empty;
        public double? Average { get; set; }
        public int Count { get; set; }
    }

    public class SectionSummaryDto
    {
        public string Key { get; set; } = string.Empty;
        public string Title { get; set; } = string.Empty;
        public double? Average { get; set; }
        public List<QuestionSummaryDto> Questions { get; set; } = new();
    }

    public class StaffSummaryDto
    {
        public int StaffId { get; set; }
        public string StaffName { get; set; } = string.Empty;
        public string? Position { get; set; }
        public double AverageStars { get; set; }
        public int RatingCount { get; set; }
        public Dictionary<string, int> TagCounts { get; set; } = new();
    }

    public class FeedbackSummaryDto
    {
        public string Month { get; set; } = string.Empty;
        public int FeedbackCount { get; set; }
        /// <summary>Điểm chung trung bình 0–10</summary>
        public double? AverageScore { get; set; }
        /// <summary>Số phiếu theo nhóm điểm chung: [0–6 chưa hài lòng, 7–8 khá, 9–10 rất hài lòng]</summary>
        public int[] ScoreGroups { get; set; } = new int[3];
        public double? AverageExpectation { get; set; }
        public int RecommendYes { get; set; }
        public int RecommendMaybe { get; set; }
        public int RecommendNo { get; set; }
        /// <summary>% gia đình chắc chắn giới thiệu (trên số phiếu có trả lời)</summary>
        public double? RecommendPercent { get; set; }
        public int LowCount { get; set; }
        public List<SectionSummaryDto> Sections { get; set; } = new();
        public List<StaffSummaryDto> Staff { get; set; } = new();
    }

    // ───────── Gia đình ─────────

    /// <summary>Phiếu đánh giá của tháng (mặc định tháng này) + bộ câu hỏi + nhân viên được chấm</summary>
    [HttpGet("family/feedback")]
    [Authorize(Roles = "FamilyMember")]
    public async Task<IActionResult> GetMine([FromQuery] int elderlyId, [FromQuery] string? month)
    {
        var userId = CurrentUserId();
        if (userId == null) return Unauthorized(ApiResponse<FamilyFeedbackPageDto>.Fail("Không xác thực được người dùng."));
        var relation = await RelationAsync(userId.Value, elderlyId);
        if (relation == null)
            return StatusCode(403, ApiResponse<FamilyFeedbackPageDto>.Fail(AccessDenied.ElderlyMessage, AccessDenied.Errors));
        if (!TryParseMonth(month, out var m))
            return BadRequest(ApiResponse<FamilyFeedbackPageDto>.Fail("Tháng không hợp lệ (dạng yyyy-MM)."));

        var fb = await LoadQuery().FirstOrDefaultAsync(f => f.ElderlyId == elderlyId && f.FamilyUserId == userId && f.Month == m);
        var monthEnd = m.AddMonths(1);
        var page = new FamilyFeedbackPageDto
        {
            Month = m.ToString("yyyy-MM"),
            Editable = m == CurrentMonth(),
            ElderlyName = await _context.ElderlyMembers.Where(e => e.ElderlyId == elderlyId).Select(e => e.FullName).FirstAsync(),
            Relation = relation,
            DaysAttended = await _context.AttendanceRecords.CountAsync(a => a.ElderlyId == elderlyId
                && a.AttendanceDate >= m && a.AttendanceDate < monthEnd && a.CheckInAt != null),
            Sections = await SectionsForAsync(elderlyId, fb),
            StaffTags = StaffTags,
            Feedback = fb == null ? null : ToDto(fb),
            StaffCandidates = await StaffCandidatesAsync(elderlyId),
        };
        return Ok(ApiResponse<FamilyFeedbackPageDto>.Ok(page, "Lấy phiếu đánh giá thành công."));
    }

    /// <summary>Gửi / sửa phiếu đánh giá của tháng hiện tại</summary>
    [HttpPut("family/feedback")]
    [Authorize(Roles = "FamilyMember")]
    public async Task<IActionResult> SaveMine([FromBody] SaveFeedbackDto dto)
    {
        var userId = CurrentUserId();
        if (userId == null) return Unauthorized(ApiResponse<FeedbackDto>.Fail("Không xác thực được người dùng."));
        var relation = await RelationAsync(userId.Value, dto.ElderlyId);
        if (relation == null)
            return StatusCode(403, ApiResponse<FeedbackDto>.Fail(AccessDenied.ElderlyMessage, AccessDenied.Errors));

        var month = CurrentMonth();
        var fb = await _context.ServiceFeedbacks.Include(f => f.StaffRatings)
            .FirstOrDefaultAsync(f => f.ElderlyId == dto.ElderlyId && f.FamilyUserId == userId && f.Month == month);

        // Câu hỏi: phải trả lời đủ các câu đang hiển thị (1–5 hoặc 0 = không áp dụng), không nhận mã lạ
        var keys = (await SectionsForAsync(dto.ElderlyId, fb)).SelectMany(s => s.Questions).Select(q => q.Key).ToList();
        var errors = new List<string>();
        var missing = keys.Count(k => !dto.Answers.ContainsKey(k));
        if (missing > 0) errors.Add($"Còn {missing} câu chưa trả lời (chọn số sao hoặc \"Không áp dụng\").");
        if (dto.Answers.Keys.Any(k => !keys.Contains(k))) errors.Add("Có câu hỏi không hợp lệ.");
        if (dto.Answers.Values.Any(v => v is < 0 or > 5)) errors.Add("Điểm mỗi câu phải từ 1 đến 5 (0 = không áp dụng).");
        if (dto.Recommend == null || !RecommendValues.Contains(dto.Recommend)) errors.Add("Câu giới thiệu trung tâm không hợp lệ.");

        // Nhân viên: chỉ người đã chăm cụ 30 ngày qua, mỗi người một lần; thẻ khen trong danh sách
        var allowed = (await StaffCandidatesAsync(dto.ElderlyId)).Select(s => s.StaffId).ToHashSet();
        if (dto.StaffRatings.GroupBy(s => s.StaffId).Any(g => g.Count() > 1)) errors.Add("Mỗi nhân viên chỉ chấm một lần.");
        if (dto.StaffRatings.Any(s => !allowed.Contains(s.StaffId)))
            errors.Add("Chỉ chấm được nhân viên đã chăm sóc người thân của bạn trong 30 ngày qua.");
        if (dto.StaffRatings.SelectMany(s => s.Tags).Any(t => !StaffTags.Contains(t))) errors.Add("Thẻ khen nhân viên không hợp lệ.");
        if (errors.Count > 0) return BadRequest(ApiResponse<FeedbackDto>.Fail(errors[0], errors));

        var answers = keys.ToDictionary(k => k, k => dto.Answers[k]);
        var score = dto.OverallScore!.Value;
        var now = VietnamTime.Now;
        var wasLow = fb != null && IsLow(fb.OverallScore ?? fb.OverallRating * 2, ParseAnswers(fb));
        var isNew = fb == null;
        if (fb == null)
        {
            fb = new ServiceFeedback { ElderlyId = dto.ElderlyId, FamilyUserId = userId.Value, Month = month, CreatedAt = now };
            await _context.ServiceFeedbacks.AddAsync(fb);
        }
        else
        {
            fb.UpdatedAt = now;
            _context.ServiceFeedbackStaffRatings.RemoveRange(fb.StaffRatings);
            fb.StaffRatings.Clear();
        }

        fb.AnswersJson = JsonSerializer.Serialize(answers);
        fb.OverallScore = score;
        fb.ExpectationPercent = dto.ExpectationPercent;
        fb.Recommend = dto.Recommend;
        fb.BestThing = Clean(dto.BestThing);
        fb.ImproveThing = Clean(dto.ImproveThing);
        fb.RespondentRelation = relation;
        fb.Comment = null;
        // Cột 1–5 cũ vẫn giữ (bắt buộc trong DB): quy đổi từ phiếu mới
        fb.OverallRating = Math.Clamp((int)Math.Round(score / 2.0, MidpointRounding.AwayFromZero), 1, 5);
        fb.MealRating = Legacy(answers, "a1");
        fb.CareRating = Legacy(answers, "a2", "a3", "a4");
        fb.AttitudeRating = Legacy(answers, "c1", "c2", "c3");
        fb.HygieneRating = Legacy(answers, "e1");
        foreach (var s in dto.StaffRatings)
            fb.StaffRatings.Add(new ServiceFeedbackStaffRating
            {
                StaffId = s.StaffId,
                Stars = s.Stars,
                Comment = Clean(s.Comment),
                Tags = s.Tags.Count == 0 ? null : string.Join(",", StaffTags.Where(s.Tags.Contains)),
            });
        await _context.SaveChangesAsync();

        // Chưa hài lòng (mới gửi, hoặc vừa chuyển sang thấp) → báo quản lý để liên hệ gia đình
        var saved = ToDto(await LoadQuery().FirstAsync(f => f.FeedbackId == fb.FeedbackId));
        if (saved.IsLow && (isNew || !wasLow))
        {
            var lowItems = AllSections.SelectMany(s => s.Questions)
                .Where(q => saved.Answers.TryGetValue(q.Key, out var v) && v is >= 1 and <= LowAnswer)
                .Select(q => $"{q.Text} ({saved.Answers[q.Key]}★)").ToList();
            await CareLogShared.NotifyManagersAsync(_context, "Gia đình chưa hài lòng",
                $"Phiếu đánh giá tháng {month:MM/yyyy} của gia đình cụ {saved.ElderlyName}: {score}/10 điểm."
                    + (lowItems.Count == 0 ? string.Empty : $" Điểm thấp: {string.Join("; ", lowItems)}.")
                    + (saved.ImproveThing == null ? string.Empty : $" Cần cải thiện: {saved.ImproveThing}"),
                "Feedback", nameof(ServiceFeedback), fb.FeedbackId);
            await _context.SaveChangesAsync();
        }

        return Ok(ApiResponse<FeedbackDto>.Ok(saved, isNew ? "Cảm ơn gia đình đã gửi đánh giá." : "Đã cập nhật đánh giá."));
    }

    // ───────── Quản lý ─────────

    [HttpGet("center/feedback/summary")]
    [Authorize(Roles = "Center,CenterManager,Admin")]
    public async Task<IActionResult> Summary([FromQuery] string? month)
    {
        if (!TryParseMonth(month, out var m))
            return BadRequest(ApiResponse<FeedbackSummaryDto>.Fail("Tháng không hợp lệ (dạng yyyy-MM)."));

        var list = (await LoadQuery().Where(f => f.Month == m).ToListAsync()).Select(ToDto).ToList();
        var staffIds = list.SelectMany(f => f.StaffRatings).Select(r => r.StaffId).Distinct().ToList();
        var positions = await _context.StaffProfiles.AsNoTracking().Where(p => staffIds.Contains(p.UserId))
            .ToDictionaryAsync(p => p.UserId, p => p.Position);

        static double? Avg(IEnumerable<double> xs) { var l = xs.ToList(); return l.Count == 0 ? null : Math.Round(l.Average(), 2); }
        var withRecommend = list.Where(f => f.Recommend != null).ToList();
        var summary = new FeedbackSummaryDto
        {
            Month = m.ToString("yyyy-MM"),
            FeedbackCount = list.Count,
            AverageScore = Avg(list.Select(f => (double)f.OverallScore)),
            ScoreGroups = new[]
            {
                list.Count(f => f.OverallScore <= LowScore),
                list.Count(f => f.OverallScore is 7 or 8),
                list.Count(f => f.OverallScore >= 9),
            },
            AverageExpectation = Avg(list.Where(f => f.ExpectationPercent != null).Select(f => (double)f.ExpectationPercent!.Value)),
            RecommendYes = withRecommend.Count(f => f.Recommend == "Yes"),
            RecommendMaybe = withRecommend.Count(f => f.Recommend == "Maybe"),
            RecommendNo = withRecommend.Count(f => f.Recommend == "No"),
            RecommendPercent = withRecommend.Count == 0 ? null
                : Math.Round(100.0 * withRecommend.Count(f => f.Recommend == "Yes") / withRecommend.Count, 1),
            LowCount = list.Count(f => f.IsLow),
            Sections = AllSections.Select(s =>
            {
                var qs = s.Questions.Select(q =>
                {
                    var vals = list.Where(f => f.Answers.TryGetValue(q.Key, out var v) && v > 0).Select(f => (double)f.Answers[q.Key]).ToList();
                    return new QuestionSummaryDto { Key = q.Key, Text = q.Text, Average = Avg(vals), Count = vals.Count };
                }).ToList();
                var all = list.SelectMany(f => s.Questions.Where(q => f.Answers.TryGetValue(q.Key, out var v) && v > 0)
                    .Select(q => (double)f.Answers[q.Key]));
                return new SectionSummaryDto { Key = s.Key, Title = s.Title, Average = Avg(all), Questions = qs };
            }).ToList(),
            Staff = list.SelectMany(f => f.StaffRatings).GroupBy(r => r.StaffId)
                .Select(g => new StaffSummaryDto
                {
                    StaffId = g.Key,
                    StaffName = g.First().StaffName,
                    Position = positions.GetValueOrDefault(g.Key),
                    AverageStars = Math.Round(g.Average(r => (double)r.Stars), 2),
                    RatingCount = g.Count(),
                    TagCounts = g.SelectMany(r => r.Tags).GroupBy(t => t).ToDictionary(t => t.Key, t => t.Count()),
                })
                .OrderByDescending(s => s.AverageStars).ThenByDescending(s => s.RatingCount).ToList(),
        };
        return Ok(ApiResponse<FeedbackSummaryDto>.Ok(summary, "Lấy tổng hợp đánh giá thành công."));
    }

    [HttpGet("center/feedback")]
    [Authorize(Roles = "Center,CenterManager,Admin")]
    public async Task<IActionResult> List([FromQuery] string? month)
    {
        if (!TryParseMonth(month, out var m))
            return BadRequest(ApiResponse<List<FeedbackDto>>.Fail("Tháng không hợp lệ (dạng yyyy-MM)."));
        var list = (await LoadQuery().Where(f => f.Month == m).ToListAsync())
            .Select(ToDto)
            .OrderByDescending(f => f.IsLow).ThenBy(f => f.OverallScore).ThenByDescending(f => f.UpdatedAt ?? f.CreatedAt)
            .ToList();
        return Ok(ApiResponse<List<FeedbackDto>>.Ok(list, "Lấy danh sách đánh giá thành công."));
    }

    /// <summary>Bộ câu hỏi (để màn quản lý hiện đúng chữ từng câu)</summary>
    [HttpGet("center/feedback/questions")]
    [Authorize(Roles = "Center,CenterManager,Admin")]
    public IActionResult Questions() => Ok(ApiResponse<List<SectionDto>>.Ok(AllSections, "Lấy bộ câu hỏi thành công."));

    // ───────── helpers ─────────

    private IQueryable<ServiceFeedback> LoadQuery() => _context.ServiceFeedbacks.AsNoTracking()
        .Include(f => f.Elderly).Include(f => f.FamilyUser)
        .Include(f => f.StaffRatings).ThenInclude(r => r.Staff);

    private static Dictionary<string, int> ParseAnswers(ServiceFeedback f) => f.AnswersJson == null
        // Phiếu cũ: quy đổi 4 tiêu chí sang câu tương ứng để tổng hợp chung
        ? new Dictionary<string, int>
        {
            ["a1"] = f.MealRating, ["a2"] = f.CareRating, ["a3"] = f.CareRating, ["a4"] = f.CareRating,
            ["c1"] = f.AttitudeRating, ["c2"] = f.AttitudeRating, ["c3"] = f.AttitudeRating, ["e1"] = f.HygieneRating,
        }
        : JsonSerializer.Deserialize<Dictionary<string, int>>(f.AnswersJson) ?? new();

    private static FeedbackDto ToDto(ServiceFeedback f)
    {
        var legacy = f.AnswersJson == null;
        var answers = ParseAnswers(f);
        var dto = new FeedbackDto
        {
            FeedbackId = f.FeedbackId,
            ElderlyId = f.ElderlyId,
            ElderlyName = f.Elderly.FullName,
            FamilyName = f.FamilyUser.FullName,
            RespondentRelation = f.RespondentRelation,
            Month = f.Month.ToString("yyyy-MM"),
            IsLegacy = legacy,
            Answers = answers,
            OverallScore = f.OverallScore ?? f.OverallRating * 2,
            ExpectationPercent = f.ExpectationPercent,
            Recommend = f.Recommend,
            BestThing = f.BestThing,
            ImproveThing = f.ImproveThing,
            Comment = f.Comment,
            CreatedAt = f.CreatedAt,
            UpdatedAt = f.UpdatedAt,
            StaffRatings = f.StaffRatings.OrderBy(r => r.Staff.FullName)
                .Select(r => new StaffRatingDto
                {
                    StaffId = r.StaffId, StaffName = r.Staff.FullName, Stars = r.Stars, Comment = r.Comment,
                    Tags = string.IsNullOrEmpty(r.Tags) ? new() : r.Tags.Split(',').ToList(),
                })
                .ToList(),
        };
        dto.IsLow = IsLow(dto.OverallScore, answers);
        return dto;
    }

    private static bool IsLow(int score, Dictionary<string, int> answers) =>
        score <= LowScore || answers.Values.Any(v => v is >= 1 and <= LowAnswer);

    /// <summary>Trung bình các câu có trả lời → 1–5 cho cột cũ; không áp dụng hết thì 3</summary>
    private static int Legacy(Dictionary<string, int> answers, params string[] keys)
    {
        var vals = keys.Where(k => answers.TryGetValue(k, out var v) && v > 0).Select(k => answers[k]).ToList();
        return vals.Count == 0 ? 3 : (int)Math.Round(vals.Average(), MidpointRounding.AwayFromZero);
    }

    private static string? Clean(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();

    /// <summary>Nhóm F (Đưa đón) chỉ hiện khi cụ có đăng ký đưa đón được duyệt, hoặc phiếu đã có câu trả lời nhóm F</summary>
    private async Task<List<SectionDto>> SectionsForAsync(int elderlyId, ServiceFeedback? existing)
    {
        var hasShuttle = await _context.ShuttleRegistrations.AnyAsync(r => r.ElderlyId == elderlyId && r.Status == "Approved")
            || (existing?.AnswersJson?.Contains("\"f1\"") ?? false);
        return AllSections.Where(s => s.Key != "F" || hasShuttle).ToList();
    }

    /// <summary>Nhân viên (role Staff) đã được phân chăm cụ trong 30 ngày qua (kế hoạch ngày + nhóm chăm sóc)</summary>
    private async Task<List<StaffCandidateDto>> StaffCandidatesAsync(int elderlyId)
    {
        var today = VietnamTime.Today;
        var from = today.AddDays(-StaffWindowDays);
        var viaAssign = await _context.StaffCareAssignments.AsNoTracking()
            .Where(a => a.ElderlyId == elderlyId && a.Plan.PlanDate >= from && a.Plan.PlanDate <= today)
            .Select(a => a.StaffId).ToListAsync();
        var viaGroups = await _context.CareGroupMembers.AsNoTracking()
            .Where(m => m.ElderlyId == elderlyId && m.Group.StaffId != null && m.Group.Plan.PlanDate >= from && m.Group.Plan.PlanDate <= today)
            .Select(m => m.Group.StaffId!.Value).ToListAsync();
        var ids = viaAssign.Concat(viaGroups).Distinct().ToList();
        if (ids.Count == 0) return new List<StaffCandidateDto>();

        var users = await _context.Users.AsNoTracking()
            .Where(u => ids.Contains(u.UserId) && u.Roles.Any(r => r.RoleName == "Staff"))
            .Select(u => new { u.UserId, u.FullName })
            .ToListAsync();
        var positions = await _context.StaffProfiles.AsNoTracking().Where(p => ids.Contains(p.UserId))
            .ToDictionaryAsync(p => p.UserId, p => p.Position);
        return users.OrderBy(u => u.FullName)
            .Select(u => new StaffCandidateDto { StaffId = u.UserId, FullName = u.FullName, Position = positions.GetValueOrDefault(u.UserId) })
            .ToList();
    }

    /// <summary>Quan hệ của người dùng với cụ ("Con", "Cháu"…); null = không phải người nhà của cụ</summary>
    private Task<string?> RelationAsync(int userId, int elderlyId) =>
        _context.ElderlyFamilyRelationships
            .Where(r => r.ElderlyId == elderlyId && r.FamilyMember.UserId == userId)
            .Select(r => r.Relationship)
            .FirstOrDefaultAsync();

    private static DateOnly CurrentMonth()
    {
        var t = VietnamTime.Today;
        return new DateOnly(t.Year, t.Month, 1);
    }

    private static bool TryParseMonth(string? text, out DateOnly month)
    {
        month = CurrentMonth();
        if (string.IsNullOrWhiteSpace(text)) return true;
        if (DateOnly.TryParseExact(text.Trim() + "-01", "yyyy-MM-dd", out var d))
        {
            month = new DateOnly(d.Year, d.Month, 1);
            return true;
        }
        return false;
    }

    private int? CurrentUserId() =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub"), out var id) ? id : null;
}
