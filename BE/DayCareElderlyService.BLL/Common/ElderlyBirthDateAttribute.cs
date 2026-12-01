using System.ComponentModel.DataAnnotations;

namespace DayCareElderlyService.BLL.Common;

/// <summary>
/// Ngày sinh người cao tuổi hợp lệ: từ 01/01/<see cref="MinYear"/> và đủ <see cref="MinAge"/> tuổi tính đến hôm nay (giờ VN).
/// Để trống thì bỏ qua (dùng [Required] riêng nếu bắt buộc).
/// </summary>
[AttributeUsage(AttributeTargets.Property)]
public sealed class ElderlyBirthDateAttribute : ValidationAttribute
{
    public const int MinAge = 60;
    public const int MinYear = 1900;

    /// <summary>Ngày sinh muộn nhất được nhận (đủ <see cref="MinAge"/> tuổi vào hôm nay)</summary>
    public static DateOnly LatestAllowed => VietnamTime.Today.AddYears(-MinAge);

    protected override ValidationResult? IsValid(object? value, ValidationContext validationContext)
    {
        if (value is not DateOnly dob) return ValidationResult.Success;

        if (dob.Year < MinYear)
            return new ValidationResult($"Ngày sinh phải từ năm {MinYear} trở về sau.");
        if (dob > VietnamTime.Today)
            return new ValidationResult("Ngày sinh không được ở tương lai.");
        if (dob > LatestAllowed)
            return new ValidationResult(
                $"Người cao tuổi phải từ {MinAge} tuổi trở lên (sinh vào hoặc trước ngày {LatestAllowed:dd/MM/yyyy}).");
        return ValidationResult.Success;
    }
}
