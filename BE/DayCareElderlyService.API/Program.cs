using System.Text;
using DayCareElderlyService.API;
using DayCareElderlyService.API.Background;
using DayCareElderlyService.API.Data;
using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.Security;
using DayCareElderlyService.BLL.Services;
using DayCareElderlyService.BLL.Services.Interfaces;
using DayCareElderlyService.DAL.Repositories;
using DayCareElderlyService.DAL.Repositories.Interfaces;
using DayCareElderlyService.Models.Data;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;

var builder = WebApplication.CreateBuilder(args);

// 1. Database Context
builder.Services.AddSingleton<DayCareElderlyService.API.Hubs.LiveUpdateInterceptor>();
builder.Services.AddDbContext<AppDbContext>((services, options) =>
    options.AddInterceptors(services.GetRequiredService<DayCareElderlyService.API.Hubs.LiveUpdateInterceptor>())
    .UseSqlServer(
        builder.Configuration.GetConnectionString("DefaultConnection"),
        // Azure SQL serverless tự tạm dừng khi rảnh; lần nối đầu báo lỗi tạm thời (40613) trong ~1 phút
        // lúc DB khởi động lại → tự thử lại thay vì trả lỗi cho người dùng.
        sql => sql.EnableRetryOnFailure(maxRetryCount: 6, maxRetryDelay: TimeSpan.FromSeconds(15), errorNumbersToAdd: null)
    )
);

// 2. JWT Authentication Configuration
var jwtSection = builder.Configuration.GetSection(JwtSettings.SectionName);
var jwtSettings = jwtSection.Get<JwtSettings>() ?? new JwtSettings();
var secretKey = Encoding.UTF8.GetBytes(jwtSettings.SecretKey);

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.RequireHttpsMetadata = false;
    options.SaveToken = true;
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = new SymmetricSecurityKey(secretKey),
        ValidateIssuer = true,
        ValidIssuer = jwtSettings.Issuer,
        ValidateAudience = true,
        ValidAudience = jwtSettings.Audience,
        ValidateLifetime = true,
        ClockSkew = TimeSpan.Zero
    };
    // SignalR (WebSocket) không gửi được header Authorization → trình duyệt gửi token qua query "access_token"
    options.Events = new JwtBearerEvents
    {
        OnMessageReceived = context =>
        {
            var token = context.Request.Query["access_token"];
            if (!string.IsNullOrEmpty(token) && context.HttpContext.Request.Path.StartsWithSegments("/hubs"))
                context.Token = token;
            return Task.CompletedTask;
        },
        // 401: chưa đăng nhập, token sai hoặc hết hạn → cùng dạng ApiResponse (trước đây body rỗng)
        OnChallenge = async context =>
        {
            context.HandleResponse();
            context.Response.StatusCode = StatusCodes.Status401Unauthorized;
            await context.Response.WriteAsJsonAsync(ApiResponse<object>.Fail(
                "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", ErrorCodes.Unauthorized));
        },
        // 403: đã đăng nhập nhưng sai role ([Authorize(Roles = ...)])
        OnForbidden = async context =>
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            await context.Response.WriteAsJsonAsync(ApiResponse<object>.Fail(
                "Bạn không có quyền thực hiện thao tác này.", ErrorCodes.AccessDenied));
        }
    };
});

// Bắt mọi lỗi chưa xử lý ở một chỗ (xem GlobalExceptionHandler)
builder.Services.AddExceptionHandler<DayCareElderlyService.API.Controllers.GlobalExceptionHandler>();
builder.Services.AddProblemDetails();

// Chat thời gian thực (SignalR)
builder.Services.AddSignalR();

builder.Services.AddAuthorization();
builder.Services.AddApiRateLimiting(builder.Configuration);

// 3. Dependency Injection (DAL & BLL)
builder.Services.AddScoped<IUnitOfWork, UnitOfWork>();
builder.Services.AddScoped<IUserRepository, UserRepository>();
builder.Services.AddScoped<IRoleRepository, RoleRepository>();

builder.Services.AddSingleton<IPasswordHasher, PasswordHasher>();
builder.Services.AddScoped<ITokenService, TokenService>();
builder.Services.AddHttpClient<IGoogleTokenValidator, GoogleTokenValidator>(c => c.Timeout = TimeSpan.FromSeconds(12));
builder.Services.AddScoped<RefreshTokenStore>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IUserService, UserService>();
builder.Services.AddScoped<IElderlyService, ElderlyService>();
builder.Services.AddHttpClient<IPayOSService, PayOSService>();
builder.Services.AddScoped<IBillingService, BillingService>();
builder.Services.AddScoped<ICareLogService, CareLogService>();
builder.Services.AddScoped<IFamilyCareLogService, FamilyCareLogService>();
builder.Services.AddScoped<IPackageActivityService, PackageActivityService>();
builder.Services.AddScoped<INotificationService, NotificationService>();
builder.Services.AddScoped<IMedicationService, MedicationService>();
builder.Services.AddScoped<IMedicationReminderService, MedicationReminderService>();
builder.Services.AddHostedService<MedicationReminderHostedService>();
builder.Services.AddSingleton<IImageStorageService, CloudinaryImageStorageService>();
builder.Services.AddScoped<ICenterStaffService, CenterStaffService>();
builder.Services.AddScoped<IStaffAssignmentService, StaffAssignmentService>();
builder.Services.AddScoped<IDailyPlanningService, DailyPlanningService>();
builder.Services.AddScoped<IIncidentReportService, IncidentReportService>();
builder.Services.AddScoped<IIncidentDefinitionService, IncidentDefinitionService>();
builder.Services.AddScoped<IIncidentOperationsService, IncidentOperationsService>();
builder.Services.AddScoped<AiShiftSuggestionService>();
builder.Services.AddScoped<IMedicalSupplyService, MedicalSupplyService>();
builder.Services.AddScoped<IMedicalSupplyAnalyticsService, MedicalSupplyAnalyticsService>();
builder.Services.AddScoped<IAttendanceService, AttendanceService>();
builder.Services.AddScoped<IHomeHandoverService, HomeHandoverService>();

// Quên mật khẩu: ưu tiên Brevo HTTPS trên Render/Production (tránh chặn cổng SMTP), Gmail SMTP ở local, fallback tự động
builder.Services.AddScoped<PasswordResetService>();
builder.Services.AddHttpClient<BrevoEmailSender>(c => c.Timeout = TimeSpan.FromSeconds(12));
builder.Services.AddTransient<SmtpEmailSender>();
{
    var emailCfg = builder.Configuration;
    var emailProvider = (emailCfg["Email:Provider"] ?? "Auto").Trim();
    var hasSmtp = !string.IsNullOrWhiteSpace(emailCfg["Email:SmtpPassword"])
        && (!string.IsNullOrWhiteSpace(emailCfg["Email:SmtpUsername"])
            || !string.IsNullOrWhiteSpace(emailCfg["Email:SenderEmail"]));
    var hasBrevo = !string.IsNullOrWhiteSpace(emailCfg["Email:BrevoApiKey"])
        && (!string.IsNullOrWhiteSpace(emailCfg["Email:SenderEmail"])
            || !string.IsNullOrWhiteSpace(emailCfg["Email:SmtpUsername"]));
    var preferCloudHttp = builder.Environment.IsProduction()
        || !string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("RENDER"));
    var showEmailContentInLogs = builder.Environment.IsDevelopment();

    builder.Services.AddTransient<IEmailSender>(sp =>
    {
        var chain = new List<IEmailSender>();

        if (emailProvider.Equals("Brevo", StringComparison.OrdinalIgnoreCase))
        {
            if (hasBrevo) chain.Add(sp.GetRequiredService<BrevoEmailSender>());
        }
        else if (emailProvider.Equals("Smtp", StringComparison.OrdinalIgnoreCase)
                 || emailProvider.Equals("Gmail", StringComparison.OrdinalIgnoreCase))
        {
            if (hasSmtp) chain.Add(sp.GetRequiredService<SmtpEmailSender>());
        }
        else
        {
            if (preferCloudHttp)
            {
                if (hasBrevo) chain.Add(sp.GetRequiredService<BrevoEmailSender>());
                if (hasSmtp) chain.Add(sp.GetRequiredService<SmtpEmailSender>());
            }
            else
            {
                if (hasSmtp) chain.Add(sp.GetRequiredService<SmtpEmailSender>());
                if (hasBrevo) chain.Add(sp.GetRequiredService<BrevoEmailSender>());
            }
        }

        if (chain.Count == 0)
        {
            return new LoggingEmailSender(
                sp.GetRequiredService<ILogger<LoggingEmailSender>>(),
                showEmailContentInLogs);
        }

        return chain.Count == 1 ? chain[0] : new FallbackEmailSender(chain);
    });
}
builder.Services.AddHostedService<HomeHandoverAutoConfirmHostedService>();
builder.Services.AddHostedService<DropoffAutoConfirmHostedService>();

// 4. CORS
builder.Services.AddCors(options =>
{
    // SR-43: chỉ cho phép origin khai báo trong Cors:AllowedOrigins (tự bỏ dấu '/' cuối nếu lỡ nhập dư); để trống = cho phép tất cả (dev).
    var allowedOrigins = (builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? Array.Empty<string>())
        .Select(o => (o ?? string.Empty).Trim().TrimEnd('/'))
        .Where(o => !string.IsNullOrWhiteSpace(o))
        .Distinct(StringComparer.OrdinalIgnoreCase)
        .ToArray();
    options.AddPolicy("Frontend", policy =>
    {
        if (allowedOrigins.Length > 0)
            policy.WithOrigins(allowedOrigins);
        else
            policy.AllowAnyOrigin();
        policy.AllowAnyHeader().AllowAnyMethod();
    });
});

// 5. Controllers
builder.Services.AddControllers()
    .ConfigureApiBehaviorOptions(options =>
    {
        // Dữ liệu sai (DataAnnotations) → trả cùng dạng ApiResponse như mọi API khác:
        // { success: false, message, errors: ["...", ...] } thay cho ProblemDetails mặc định (errors là object).
        options.InvalidModelStateResponseFactory = context =>
        {
            var errors = context.ModelState.Values
                .SelectMany(v => v.Errors)
                .Select(e => string.IsNullOrWhiteSpace(e.ErrorMessage) ? "Giá trị không hợp lệ." : e.ErrorMessage)
                .Distinct()
                .ToList();
            // message = lỗi đầu tiên (người dùng đọc được ngay), errors = toàn bộ danh sách
            return new Microsoft.AspNetCore.Mvc.BadRequestObjectResult(
                DayCareElderlyService.BLL.Common.ApiResponse<object>.Fail(
                    errors.FirstOrDefault() ?? "Dữ liệu không hợp lệ.", ErrorCodes.Validation, errors));
        };
    });
builder.Services.AddEndpointsApiExplorer();

// 6. Swagger with JWT Bearer support
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "Day Care Elderly Service API",
        Version = "v1",
        Description = "API hệ thống chăm sóc người cao tuổi (Authentication, JWT Token & Admin CRUD)"
    });

    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "Bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Nhập access token JWT (không cần gõ tiền tố Bearer, swagger sẽ tự thêm)"
    });

    options.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference
                {
                    Type = ReferenceType.SecurityScheme,
                    Id = "Bearer"
                }
            },
            Array.Empty<string>()
        }
    });
});

var app = builder.Build();

// Danh mục dịch vụ bổ sung cố định: tạo bảng và đồng bộ nội dung trên cả DB mới lẫn DB đang chạy.
await using (var scope = app.Services.CreateAsyncScope())
{
    var context = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await AddServiceSchema.EnsureAsync(context);
    await RegistrationAddServicesSchema.EnsureAsync(context);
    await InvoiceSchema.EnsureAsync(context);
    await CancellationRefundSchema.EnsureAsync(context);
    await ShuttleSchema.EnsureAsync(context);
    await RefreshTokenSchema.EnsureAsync(context);
    await OperationsSchema.EnsureFeaturesAsync(context);
    await MedicalIncidentSchema.EnsureSchemaAndSeedAsync(context);
}

// Idempotent schema sync + demo seed (Development only; không xóa data thật)
if (app.Environment.IsDevelopment())
{
    await DbInitializer.SeedDefaultDataAsync(app.Services);
}

await using (var opsScope = app.Services.CreateAsyncScope())
{
    var context = opsScope.ServiceProvider.GetRequiredService<AppDbContext>();
    await OperationsSchema.EnsureAsync(context);
}
// Swagger bật ở mọi môi trường (kể cả Production trên Render) để team test API
app.UseSwagger();
app.UseSwaggerUI(c =>
{
    c.SwaggerEndpoint("/swagger/v1/swagger.json", "Day Care Elderly Service API v1");
});

app.UseApiForwardedHeaders();
app.UseExceptionHandler();

app.UseHttpsRedirection();

app.UseCors("Frontend");

app.UseAuthentication();
app.UseRateLimiter();
app.UseAuthorization();

app.MapControllers();
app.MapHub<DayCareElderlyService.API.Hubs.ChatHub>(DayCareElderlyService.API.Hubs.ChatHub.Path);

app.Run();
