using DayCareElderlyService.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.Models.Data;

/// <summary>
/// Cấu hình EF cho các bảng / cột bổ sung (xem Entities/OperationsEntities.cs).
/// Tách file để không phải sửa AppDbContext.cs gốc.
/// </summary>
public partial class AppDbContext
{
    public virtual DbSet<StaffProfile> StaffProfiles { get; set; }
    public virtual DbSet<AuthorizedPickupPerson> AuthorizedPickupPersons { get; set; }
    public virtual DbSet<AbsenceReport> AbsenceReports { get; set; }
    public virtual DbSet<StaffRequest> StaffRequests { get; set; }
    public virtual DbSet<HomeHandover> HomeHandovers { get; set; }
    public virtual DbSet<ServiceFeedback> ServiceFeedbacks { get; set; }
    public virtual DbSet<ServiceFeedbackStaffRating> ServiceFeedbackStaffRatings { get; set; }
    public virtual DbSet<ShuttleRegistration> ShuttleRegistrations { get; set; }
    public virtual DbSet<PasswordResetCode> PasswordResetCodes { get; set; }
    public virtual DbSet<RefreshToken> RefreshTokens { get; set; }
    public virtual DbSet<IncidentDefinition> IncidentDefinitions { get; set; }
    public virtual DbSet<AddService> AddServices { get; set; }
    public virtual DbSet<AddServiceRegistration> AddServiceRegistrations { get; set; }

    partial void OnModelCreatingPartial(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<AddService>(entity =>
        {
            entity.ToTable("AddService");
            entity.HasKey(e => e.AddServiceId);
            entity.HasIndex(e => e.Code, "UQ_AddService_Code").IsUnique();
            entity.HasIndex(e => new { e.IsActive, e.DisplayOrder }, "IX_AddService_Active_Order");
            entity.Property(e => e.Code).HasMaxLength(50);
            entity.Property(e => e.ServiceName).HasMaxLength(150);
            entity.Property(e => e.Category).HasMaxLength(80);
            entity.Property(e => e.Description).HasMaxLength(1000);
            entity.Property(e => e.DetailsJson).HasMaxLength(4000);
            entity.Property(e => e.TargetAudience).HasMaxLength(500);
            entity.Property(e => e.PriceNote).HasMaxLength(200);
            entity.Property(e => e.IsActive).HasDefaultValue(true);
            entity.Property(e => e.CreatedAt).HasPrecision(0).HasDefaultValueSql("(sysdatetime())");
        });

        modelBuilder.Entity<AddServiceRegistration>(entity =>
        {
            entity.HasKey(e => e.AddServiceRegistrationId);
            entity.HasIndex(e => new { e.FamilyUserId, e.CreatedAt }, "IX_AddServiceRegistrations_Family_Created");
            entity.HasIndex(e => new { e.ElderlyId, e.Status }, "IX_AddServiceRegistrations_Elderly_Status");
            entity.Property(e => e.Status).HasMaxLength(20).HasDefaultValue("Pending");
            entity.Property(e => e.RequestNote).HasMaxLength(500);
            entity.Property(e => e.CenterNote).HasMaxLength(500);
            entity.Property(e => e.CreatedAt).HasPrecision(0).HasDefaultValueSql("(sysdatetime())");
            entity.Property(e => e.ReviewedAt).HasPrecision(0);

            entity.HasOne(e => e.AddService).WithMany()
                .HasForeignKey(e => e.AddServiceId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_AddServiceRegistrations_AddService");
            entity.HasOne(e => e.Elderly).WithMany()
                .HasForeignKey(e => e.ElderlyId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("FK_AddServiceRegistrations_Elderly");
            entity.HasOne(e => e.FamilyUser).WithMany()
                .HasForeignKey(e => e.FamilyUserId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_AddServiceRegistrations_FamilyUser");
        });

        modelBuilder.Entity<IncidentDefinition>(entity =>
        {
            entity.HasKey(e => e.DefinitionId);
            entity.HasIndex(e => e.Code, "UQ_IncidentDefinitions_Code").IsUnique();
            entity.Property(e => e.Code).HasMaxLength(50);
            entity.Property(e => e.Name).HasMaxLength(150);
            entity.Property(e => e.Category).HasMaxLength(80);
            entity.Property(e => e.DefaultSeverity).HasMaxLength(30).HasDefaultValue("Medium");
            entity.Property(e => e.Criteria).HasMaxLength(1000);
            entity.Property(e => e.FirstAidGuide).HasMaxLength(1000);
            entity.Property(e => e.RequiresDoctorDecision).HasDefaultValue(true);
            entity.Property(e => e.IsActive).HasDefaultValue(true);
            entity.Property(e => e.CreatedAt).HasPrecision(0).HasDefaultValueSql("(sysdatetime())");
        });

        modelBuilder.Entity<IncidentReport>(entity =>
        {
            entity.Property(e => e.HandlingActions).HasMaxLength(2000);
            entity.Property(e => e.HospitalName).HasMaxLength(200);
            entity.Property(e => e.HospitalTransferAt).HasPrecision(0);
            entity.Property(e => e.HospitalEscort).HasMaxLength(200);
            entity.Property(e => e.SupplyChargeAmount).HasColumnType("decimal(18, 2)").HasDefaultValue(0m);
            entity.Property(e => e.MedicalDecision).HasMaxLength(50);
            entity.Property(e => e.DecisionNotes).HasMaxLength(1500);
            entity.Property(e => e.DecisionAt).HasPrecision(0);

            entity.HasOne(d => d.HandledByNavigation).WithMany()
                .HasForeignKey(d => d.HandledBy)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_IncidentReports_HandledBy");

            entity.HasOne(d => d.IncidentDefinition).WithMany(p => p.IncidentReports)
                .HasForeignKey(d => d.IncidentDefinitionId)
                .OnDelete(DeleteBehavior.SetNull)
                .HasConstraintName("FK_IncidentReports_Definition");

            entity.HasOne(d => d.DecisionByNavigation).WithMany()
                .HasForeignKey(d => d.DecisionBy)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_IncidentReports_DecisionBy");
        });

        modelBuilder.Entity<SupplyTransaction>(entity =>
        {
            entity.Property(e => e.UnitPrice).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.PaymentStatus).HasMaxLength(20).HasDefaultValue("Pending");
            entity.Property(e => e.SettledAt).HasPrecision(0);
            entity.Property(e => e.PaymentMethod).HasMaxLength(30);
            entity.Property(e => e.PaymentNote).HasMaxLength(500);
            entity.HasIndex(e => e.IncidentId, "IX_SupplyTransactions_IncidentId");
            entity.HasIndex(e => new { e.ElderlyId, e.OccurredAt }, "IX_SupplyTransactions_Elderly_OccurredAt")
                .IsDescending(false, true);

            entity.HasOne(d => d.Incident).WithMany(p => p.SupplyTransactions)
                .HasForeignKey(d => d.IncidentId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_SupplyTransactions_IncidentReports");

            entity.HasOne(d => d.Elderly).WithMany()
                .HasForeignKey(d => d.ElderlyId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_SupplyTransactions_ElderlyMembers");

            entity.HasOne(d => d.SettledByNavigation).WithMany()
                .HasForeignKey(d => d.SettledBy)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_SupplyTransactions_SettledBy");
        });

        modelBuilder.Entity<MedicalSupply>(entity =>
        {
            entity.Property(e => e.UnitPrice).HasColumnType("decimal(18, 2)").HasDefaultValue(0m);
        });

        modelBuilder.Entity<AttendanceRecord>(entity =>
        {
            entity.HasOne(d => d.PickupPerson).WithMany()
                .HasForeignKey(d => d.PickupPersonId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_AttendanceRecords_PickupPerson");
        });

        modelBuilder.Entity<StaffProfile>(entity =>
        {
            entity.HasKey(e => e.UserId);
            entity.Property(e => e.UserId).ValueGeneratedNever();
            entity.Property(e => e.Position).HasMaxLength(100);
            entity.Property(e => e.Qualification).HasMaxLength(300);
            entity.Property(e => e.UpdatedAt).HasPrecision(0);

            entity.HasOne(d => d.User).WithOne(u => u.StaffProfile)
                .HasForeignKey<StaffProfile>(d => d.UserId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("FK_StaffProfiles_Users");
        });

        modelBuilder.Entity<AuthorizedPickupPerson>(entity =>
        {
            entity.HasKey(e => e.PickupPersonId);
            entity.HasIndex(e => e.ElderlyId, "IX_AuthorizedPickupPersons_ElderlyId");
            entity.Property(e => e.FullName).HasMaxLength(150);
            entity.Property(e => e.Relationship).HasMaxLength(50);
            entity.Property(e => e.PhoneNumber).HasMaxLength(20);
            entity.Property(e => e.IdCardLast4).HasMaxLength(4);
            entity.Property(e => e.IsActive).HasDefaultValue(true);
            entity.Property(e => e.CreatedAt).HasPrecision(0).HasDefaultValueSql("(sysdatetime())");

            entity.HasOne(d => d.Elderly).WithMany()
                .HasForeignKey(d => d.ElderlyId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("FK_AuthorizedPickupPersons_Elderly");
        });

        modelBuilder.Entity<AbsenceReport>(entity =>
        {
            entity.HasKey(e => e.AbsenceId);
            entity.HasIndex(e => new { e.ElderlyId, e.AbsenceDate }, "UQ_AbsenceReports_ElderlyDate").IsUnique();
            entity.Property(e => e.Reason).HasMaxLength(500);
            entity.Property(e => e.CreatedAt).HasPrecision(0).HasDefaultValueSql("(sysdatetime())");

            entity.HasOne(d => d.Elderly).WithMany()
                .HasForeignKey(d => d.ElderlyId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("FK_AbsenceReports_Elderly");
            entity.HasOne(d => d.ReportedByNavigation).WithMany()
                .HasForeignKey(d => d.ReportedBy)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_AbsenceReports_Users");
        });

        modelBuilder.Entity<StaffRequest>(entity =>
        {
            entity.HasKey(e => e.RequestId);
            entity.HasIndex(e => new { e.StaffId, e.RequestDate }, "IX_StaffRequests_StaffDate");
            entity.Property(e => e.RequestType).HasMaxLength(20);
            entity.Property(e => e.Status).HasMaxLength(20).HasDefaultValue("Pending");
            entity.Property(e => e.Reason).HasMaxLength(500);
            entity.Property(e => e.ReviewNote).HasMaxLength(500);
            entity.Property(e => e.ReviewedAt).HasPrecision(0);
            entity.Property(e => e.CreatedAt).HasPrecision(0).HasDefaultValueSql("(sysdatetime())");

            entity.HasOne(d => d.Staff).WithMany()
                .HasForeignKey(d => d.StaffId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_StaffRequests_Staff");
            entity.HasOne(d => d.SwapWithStaff).WithMany()
                .HasForeignKey(d => d.SwapWithStaffId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_StaffRequests_SwapStaff");
            entity.HasOne(d => d.Reviewer).WithMany()
                .HasForeignKey(d => d.ReviewedBy)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_StaffRequests_Reviewer");
        });

        modelBuilder.Entity<HomeHandover>(entity =>
        {
            entity.HasKey(e => e.HandoverId);
            entity.HasIndex(e => new { e.ElderlyId, e.HandoverDate, e.Direction }, "UQ_HomeHandovers_Elderly_Date_Direction").IsUnique();
            entity.HasIndex(e => new { e.ConfirmStatus, e.ConfirmDeadline }, "IX_HomeHandovers_Status_Deadline");
            entity.Property(e => e.Direction).HasMaxLength(20);
            entity.Property(e => e.HandedAt).HasPrecision(0);
            entity.Property(e => e.Notes).HasMaxLength(300);
            entity.Property(e => e.ConfirmStatus).HasMaxLength(20).HasDefaultValue("Pending");
            entity.Property(e => e.ConfirmDeadline).HasPrecision(0);
            entity.Property(e => e.ConfirmedAt).HasPrecision(0);
            entity.Property(e => e.DisputeReason).HasMaxLength(500);
            entity.Property(e => e.CreatedAt).HasPrecision(0).HasDefaultValueSql("(sysdatetime())");

            entity.HasOne(d => d.Elderly).WithMany()
                .HasForeignKey(d => d.ElderlyId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("FK_HomeHandovers_Elderly");
            entity.HasOne(d => d.HandledByNavigation).WithMany()
                .HasForeignKey(d => d.HandledBy)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_HomeHandovers_HandledBy");
            entity.HasOne(d => d.ConfirmedByNavigation).WithMany()
                .HasForeignKey(d => d.ConfirmedBy)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_HomeHandovers_ConfirmedBy");
        });

        modelBuilder.Entity<ServiceFeedback>(entity =>
        {
            entity.HasKey(e => e.FeedbackId);
            entity.HasIndex(e => new { e.ElderlyId, e.FamilyUserId, e.Month }, "UQ_ServiceFeedbacks_Elderly_Family_Month").IsUnique();
            entity.HasIndex(e => e.Month, "IX_ServiceFeedbacks_Month");
            entity.Property(e => e.Comment).HasMaxLength(1000);
            entity.Property(e => e.CreatedAt).HasPrecision(0).HasDefaultValueSql("(sysdatetime())");
            entity.Property(e => e.UpdatedAt).HasPrecision(0);
            entity.Property(e => e.AnswersJson).HasMaxLength(2000);
            entity.Property(e => e.Recommend).HasMaxLength(10);
            entity.Property(e => e.BestThing).HasMaxLength(1000);
            entity.Property(e => e.ImproveThing).HasMaxLength(1000);
            entity.Property(e => e.RespondentRelation).HasMaxLength(50);

            entity.HasOne(d => d.Elderly).WithMany()
                .HasForeignKey(d => d.ElderlyId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("FK_ServiceFeedbacks_Elderly");
            entity.HasOne(d => d.FamilyUser).WithMany()
                .HasForeignKey(d => d.FamilyUserId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_ServiceFeedbacks_FamilyUser");
        });

        modelBuilder.Entity<ServiceFeedbackStaffRating>(entity =>
        {
            entity.HasKey(e => e.RatingId);
            entity.HasIndex(e => new { e.FeedbackId, e.StaffId }, "UQ_ServiceFeedbackStaffRatings_Feedback_Staff").IsUnique();
            entity.HasIndex(e => e.StaffId, "IX_ServiceFeedbackStaffRatings_StaffId");
            entity.Property(e => e.Comment).HasMaxLength(500);
            entity.Property(e => e.Tags).HasMaxLength(200);

            entity.HasOne(d => d.Feedback).WithMany(p => p.StaffRatings)
                .HasForeignKey(d => d.FeedbackId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("FK_ServiceFeedbackStaffRatings_Feedback");
            entity.HasOne(d => d.Staff).WithMany()
                .HasForeignKey(d => d.StaffId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_ServiceFeedbackStaffRatings_Staff");
        });

        modelBuilder.Entity<ShuttleRegistration>(entity =>
        {
            entity.HasKey(e => e.RegistrationId);
            entity.HasIndex(e => new { e.ElderlyId, e.Status }, "IX_ShuttleRegistrations_Elderly_Status");
            entity.Property(e => e.PickupAddress).HasMaxLength(300);
            entity.Property(e => e.Direction).HasMaxLength(10).HasDefaultValue("Both");
            entity.Property(e => e.HasWheelchair).HasDefaultValue(false);
            entity.Property(e => e.NeedsBoardingAssistance).HasDefaultValue(false);
            entity.Property(e => e.Notes).HasMaxLength(500);
            entity.Property(e => e.Status).HasMaxLength(20).HasDefaultValue("Pending");
            entity.Property(e => e.ReviewedAt).HasPrecision(0);
            entity.Property(e => e.ReviewNote).HasMaxLength(500);
            entity.Property(e => e.CreatedAt).HasPrecision(0).HasDefaultValueSql("(sysdatetime())");

            entity.HasOne(d => d.Elderly).WithMany()
                .HasForeignKey(d => d.ElderlyId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("FK_ShuttleRegistrations_Elderly");
            entity.HasOne(d => d.RequestedByNavigation).WithMany()
                .HasForeignKey(d => d.RequestedBy)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_ShuttleRegistrations_RequestedBy");
            entity.HasOne(d => d.ReviewedByNavigation).WithMany()
                .HasForeignKey(d => d.ReviewedBy)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_ShuttleRegistrations_ReviewedBy");
        });

        modelBuilder.Entity<PasswordResetCode>(entity =>
        {
            entity.HasKey(e => e.ResetId);
            entity.HasIndex(e => new { e.UserId, e.CreatedAt }, "IX_PasswordResetCodes_User_Created");
            entity.Property(e => e.CodeHash).HasMaxLength(64);
            entity.Property(e => e.ExpiresAt).HasPrecision(0);
            entity.Property(e => e.UsedAt).HasPrecision(0);
            entity.Property(e => e.CreatedAt).HasPrecision(0).HasDefaultValueSql("(sysdatetime())");

            entity.HasOne(d => d.User).WithMany()
                .HasForeignKey(d => d.UserId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("FK_PasswordResetCodes_User");
        });

        modelBuilder.Entity<RefreshToken>(entity =>
        {
            entity.HasKey(e => e.RefreshTokenId);
            entity.HasIndex(e => e.TokenHash, "UX_RefreshTokens_TokenHash").IsUnique();
            entity.HasIndex(e => new { e.UserId, e.RevokedAt }, "IX_RefreshTokens_User");
            entity.Property(e => e.TokenHash).HasMaxLength(64);
            entity.Property(e => e.PasswordStamp).HasMaxLength(64);
            entity.Property(e => e.DeviceName).HasMaxLength(120);
            entity.Property(e => e.CreatedAt).HasPrecision(0).HasDefaultValueSql("(sysutcdatetime())");
            entity.Property(e => e.ExpiresAt).HasPrecision(0);
            entity.Property(e => e.LastUsedAt).HasPrecision(0);
            entity.Property(e => e.RevokedAt).HasPrecision(0);

            entity.HasOne(d => d.User).WithMany()
                .HasForeignKey(d => d.UserId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("FK_RefreshTokens_User");
        });
    }
}
