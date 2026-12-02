using System.Text;
using DayCareElderlyService.API.Background;
using DayCareElderlyService.API.Data;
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
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(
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
        }
    };
});

// Chat thời gian thực (SignalR)
builder.Services.AddSignalR();

builder.Services.AddAuthorization();

// 3. Dependency Injection (DAL & BLL)
builder.Services.AddScoped<IUnitOfWork, UnitOfWork>();
builder.Services.AddScoped<IUserRepository, UserRepository>();
builder.Services.AddScoped<IRoleRepository, RoleRepository>();

builder.Services.AddSingleton<IPasswordHasher, PasswordHasher>();
builder.Services.AddScoped<ITokenService, TokenService>();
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
builder.Services.AddScoped<IIncidentOperationsService, IncidentOperationsService>();
builder.Services.AddScoped<AiShiftSuggestionService>();
builder.Services.AddScoped<IMedicalSupplyService, MedicalSupplyService>();
builder.Services.AddScoped<IMedicalSupplyAnalyticsService, MedicalSupplyAnalyticsService>();
builder.Services.AddScoped<IAttendanceService, AttendanceService>();
builder.Services.AddScoped<IHomeHandoverService, HomeHandoverService>();

// Quên mật khẩu: gửi mã qua Brevo nếu có Email:BrevoApiKey; chưa có thì chỉ ghi log (Development in cả mã để test)
builder.Services.AddScoped<PasswordResetService>();
if (!string.IsNullOrWhiteSpace(builder.Configuration["Email:BrevoApiKey"]))
    builder.Services.AddHttpClient<IEmailSender, BrevoEmailSender>();
else
    builder.Services.AddSingleton<IEmailSender>(sp => new LoggingEmailSender(
        sp.GetRequiredService<ILogger<LoggingEmailSender>>(), builder.Environment.IsDevelopment()));
builder.Services.AddHostedService<HomeHandoverAutoConfirmHostedService>();

// 4. CORS
builder.Services.AddCors(options =>
{
    // SR-43: chỉ cho phép origin khai báo trong Cors:AllowedOrigins; để trống = cho phép tất cả (dev).
    var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? Array.Empty<string>();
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
            return new Microsoft.AspNetCore.Mvc.BadRequestObjectResult(
                DayCareElderlyService.BLL.Common.ApiResponse<object>.Fail("Dữ liệu không hợp lệ.", errors));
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

// Idempotent schema sync + demo seed (Development only; không xóa data thật)
if (app.Environment.IsDevelopment())
{
    await DbInitializer.SeedDefaultDataAsync(app.Services);
}
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(c =>
    {
        c.SwaggerEndpoint("/swagger/v1/swagger.json", "Day Care Elderly Service API v1");
    });
}

app.UseHttpsRedirection();

app.UseCors("Frontend");

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.MapHub<DayCareElderlyService.API.Hubs.ChatHub>(DayCareElderlyService.API.Hubs.ChatHub.Path);

app.Run();
