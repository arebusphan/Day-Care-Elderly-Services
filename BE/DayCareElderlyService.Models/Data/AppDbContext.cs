using System;
using System.Collections.Generic;
using DayCareElderlyService.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.Models.Data;

public partial class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options)
        : base(options)
    {
    }

    public virtual DbSet<AttendanceRecord> AttendanceRecords { get; set; }

    public virtual DbSet<AuditLog> AuditLogs { get; set; }

    public virtual DbSet<CareLog> CareLogs { get; set; }

    public virtual DbSet<CareLogPhoto> CareLogPhotos { get; set; }

    public virtual DbSet<Conversation> Conversations { get; set; }

    public virtual DbSet<DailySchedulePlan> DailySchedulePlans { get; set; }

    public virtual DbSet<ElderlyFamilyRelationship> ElderlyFamilyRelationships { get; set; }

    public virtual DbSet<ElderlyMember> ElderlyMembers { get; set; }

    public virtual DbSet<FamilyMember> FamilyMembers { get; set; }

    public virtual DbSet<IncidentReport> IncidentReports { get; set; }

    public virtual DbSet<Invoice> Invoices { get; set; }

    public virtual DbSet<MedicalSupply> MedicalSupplies { get; set; }

    public virtual DbSet<Message> Messages { get; set; }

    public virtual DbSet<MedicationPlan> MedicationPlans { get; set; }

    public virtual DbSet<MedicationRecord> MedicationRecords { get; set; }

    public virtual DbSet<Notification> Notifications { get; set; }

    public virtual DbSet<PackageActivity> PackageActivities { get; set; }

    public virtual DbSet<Payment> Payments { get; set; }

    public virtual DbSet<Role> Roles { get; set; }

    public virtual DbSet<ServicePackage> ServicePackages { get; set; }

    public virtual DbSet<ServiceRegistration> ServiceRegistrations { get; set; }

    public virtual DbSet<StaffCareAssignment> StaffCareAssignments { get; set; }

    public virtual DbSet<DailyCareGroup> DailyCareGroups { get; set; }

    public virtual DbSet<CareGroupMember> CareGroupMembers { get; set; }

    public virtual DbSet<DailyAttendanceForecast> DailyAttendanceForecasts { get; set; }

    public virtual DbSet<StaffSchedule> StaffSchedules { get; set; }

    public virtual DbSet<SupplyTransaction> SupplyTransactions { get; set; }

    public virtual DbSet<User> Users { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<AttendanceRecord>(entity =>
        {
            entity.HasKey(e => e.AttendanceId);

            entity.HasIndex(e => e.AttendanceDate, "IX_AttendanceRecords_Date");

            entity.HasIndex(e => new { e.ElderlyId, e.AttendanceDate }, "UX_AttendanceRecords_Elderly_Date").IsUnique();

            entity.Property(e => e.AttendanceId);
            entity.Property(e => e.Status)
                .HasMaxLength(30)
                .HasDefaultValue("Present");
            entity.Property(e => e.CheckInTime).HasColumnType("time");
            entity.Property(e => e.CheckOutTime).HasColumnType("time");
            entity.Property(e => e.CheckInAt).HasColumnType("datetime2");
            entity.Property(e => e.CheckOutAt).HasColumnType("datetime2");
            entity.Property(e => e.CreatedAt)
                .HasColumnType("datetime2")
                .HasDefaultValueSql("(sysdatetime())");
            entity.Property(e => e.UpdatedAt).HasColumnType("datetime2");
            entity.Property(e => e.Notes).HasMaxLength(500);
            entity.Property(e => e.CorrectionReason).HasMaxLength(500);

            entity.Property(e => e.IsCheckInConfirmed).HasDefaultValue(false);
            entity.Property(e => e.IsCheckOutConfirmed).HasDefaultValue(false);

            entity.Property(e => e.IsDropoffConfirmationRequired).HasDefaultValue(false);
            entity.Property(e => e.DropoffConfirmStatus).HasMaxLength(30);
            entity.Property(e => e.DropoffConfirmDeadline).HasColumnType("datetime2");
            entity.Property(e => e.DropoffConfirmedAt).HasColumnType("datetime2");
            entity.Property(e => e.DropoffConfirmedBy);

            entity.HasOne(d => d.CheckedInByNavigation).WithMany()
                .HasForeignKey(d => d.CheckedInBy)
                .HasConstraintName("FK_AttendanceRecords_CheckedInBy_Users");

            entity.HasOne(d => d.CheckedOutByNavigation).WithMany()
                .HasForeignKey(d => d.CheckedOutBy)
                .HasConstraintName("FK_AttendanceRecords_CheckedOutBy_Users");

            entity.HasOne(d => d.Elderly).WithMany(p => p.AttendanceRecords)
                .HasForeignKey(d => d.ElderlyId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_AttendanceRecords_Elderly");

            entity.HasOne(d => d.Registration).WithMany(p => p.AttendanceRecords)
                .HasForeignKey(d => d.RegistrationId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_AttendanceRecords_Registration");
        });

        modelBuilder.Entity<AuditLog>(entity =>
        {
            entity.HasKey(e => e.AuditLogId);

            entity.HasIndex(e => new { e.EntityName, e.EntityId, e.CreatedAt }, "IX_AuditLogs_Entity_CreatedAt");
            entity.HasIndex(e => new { e.ActorUserId, e.CreatedAt }, "IX_AuditLogs_Actor_CreatedAt");

            entity.Property(e => e.Action).HasMaxLength(100);
            entity.Property(e => e.EntityName).HasMaxLength(100);
            entity.Property(e => e.EntityId).HasMaxLength(100);
            entity.Property(e => e.Details).HasColumnType("nvarchar(max)");
            entity.Property(e => e.CreatedAt).HasPrecision(0).HasDefaultValueSql("(sysdatetime())");

            entity.HasOne(e => e.ActorUser).WithMany()
                .HasForeignKey(e => e.ActorUserId)
                .OnDelete(DeleteBehavior.SetNull)
                .HasConstraintName("FK_AuditLogs_Users");
        });

        modelBuilder.Entity<CareLog>(entity =>
        {
            entity.HasIndex(e => new { e.ElderlyId, e.RecordedAt }, "IX_CareLogs_ElderlyRecordedAt").IsDescending(false, true);

            entity.Property(e => e.CareLogId);
            entity.Property(e => e.CareType).HasMaxLength(50);
            entity.Property(e => e.BloodPressure).HasMaxLength(20);
            entity.Property(e => e.BloodGlucose).HasColumnType("decimal(5, 2)");
            entity.Property(e => e.RecordedAt)
                .HasPrecision(0)
                .HasDefaultValueSql("(sysdatetime())");

            entity.HasOne(d => d.Elderly).WithMany(p => p.CareLogs)
                .HasForeignKey(d => d.ElderlyId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_CareLogs_Elderly");

            entity.HasOne(d => d.Staff).WithMany()
                .HasForeignKey(d => d.StaffId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_CareLogs_Users");

            entity.HasOne(d => d.PackageActivity).WithMany(p => p.CareLogs)
                .HasForeignKey(d => d.PackageActivityId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_CareLogs_PackageActivities");
        });

        modelBuilder.Entity<CareLogPhoto>(entity =>
        {
            entity.Property(e => e.CareLogPhotoId);
            entity.Property(e => e.FileUrl).HasMaxLength(1000);
            entity.Property(e => e.MediaType).HasMaxLength(10).HasDefaultValue("Image");
            entity.Property(e => e.PublicId).HasMaxLength(300);
            entity.Property(e => e.UploadedAt)
                .HasPrecision(0)
                .HasDefaultValueSql("(sysdatetime())");

            entity.HasOne(d => d.CareLog).WithMany(p => p.CareLogPhotos)
                .HasForeignKey(d => d.CareLogId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_CareLogPhotos_CareLogs");
        });

        modelBuilder.Entity<Conversation>(entity =>
        {
            entity.HasKey(e => e.ConversationId);

            entity.HasIndex(e => new { e.ElderlyId, e.FamilyUserId, e.StaffUserId }, "UQ_Conversations_Elderly_Family_Staff").IsUnique();
            entity.HasIndex(e => e.LastMessageAt, "IX_Conversations_LastMessageAt");

            entity.Property(e => e.CreatedAt).HasPrecision(0).HasDefaultValueSql("(sysdatetime())");
            entity.Property(e => e.UpdatedAt).HasPrecision(0);
            entity.Property(e => e.LastMessageAt).HasPrecision(0);
            entity.Property(e => e.IsClosed).HasDefaultValue(false);

            entity.HasOne(e => e.Elderly).WithMany()
                .HasForeignKey(e => e.ElderlyId)
                .OnDelete(DeleteBehavior.NoAction)
                .HasConstraintName("FK_Conversations_ElderlyMembers");

            entity.HasOne(e => e.FamilyUser).WithMany()
                .HasForeignKey(e => e.FamilyUserId)
                .OnDelete(DeleteBehavior.NoAction)
                .HasConstraintName("FK_Conversations_FamilyUsers");

            entity.HasOne(e => e.StaffUser).WithMany()
                .HasForeignKey(e => e.StaffUserId)
                .OnDelete(DeleteBehavior.NoAction)
                .HasConstraintName("FK_Conversations_StaffUsers");
        });

        modelBuilder.Entity<DailySchedulePlan>(entity =>
        {
            entity.HasKey(e => e.PlanId);

            entity.HasIndex(e => e.PlanDate, "UQ_DailySchedulePlans_Date").IsUnique();

            entity.Property(e => e.PlanId);
            entity.Property(e => e.Status).HasMaxLength(30).HasDefaultValue("Draft");
            entity.Property(e => e.Notes).HasMaxLength(1000);
            entity.Property(e => e.CreatedAt).HasPrecision(0).HasDefaultValueSql("(sysdatetime())");
            entity.Property(e => e.ConfirmedAt).HasPrecision(0);
            entity.Property(e => e.UpdatedAt).HasPrecision(0);

            entity.HasOne(d => d.ConfirmedByNavigation).WithMany()
                .HasForeignKey(d => d.ConfirmedBy)
                .HasConstraintName("FK_DailySchedulePlans_Users");
        });

        modelBuilder.Entity<DailyAttendanceForecast>(entity =>
        {
            entity.ToTable("DailyAttendanceForecasts");
            entity.HasKey(e => e.ForecastId);

            entity.HasIndex(e => new { e.PlanId, e.ElderlyId }, "UQ_DailyAttendanceForecast_Plan_Elderly").IsUnique();
            entity.HasIndex(e => e.PlanId, "IX_DailyAttendanceForecast_PlanId");

            entity.Property(e => e.AttendanceStatus).HasMaxLength(20).HasDefaultValue("Attending");
            entity.Property(e => e.Reason).HasMaxLength(500);
            entity.Property(e => e.CreatedAt).HasPrecision(0).HasDefaultValueSql("(sysdatetime())");
            entity.Property(e => e.UpdatedAt).HasPrecision(0);

            entity.HasOne(d => d.Plan).WithMany(p => p.AttendanceForecasts)
                .HasForeignKey(d => d.PlanId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("FK_DailyAttendanceForecast_Plans");

            entity.HasOne(d => d.Elderly).WithMany()
                .HasForeignKey(d => d.ElderlyId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("FK_DailyAttendanceForecast_Elderly");
        });

        modelBuilder.Entity<DailyCareGroup>(entity =>
        {
            entity.HasKey(e => e.GroupId);

            entity.HasIndex(e => e.PlanId, "IX_DailyCareGroups_PlanId");
            entity.HasIndex(e => e.StaffId, "IX_DailyCareGroups_StaffId");

            entity.Property(e => e.GroupId);
            entity.Property(e => e.GroupName).HasMaxLength(100);
            entity.Property(e => e.GroupType).HasMaxLength(20).HasDefaultValue("Normal");
            entity.Property(e => e.MaxNormalCapacity).HasDefaultValue(10);
            entity.Property(e => e.MaxSupportCapacity).HasDefaultValue(4);
            entity.Property(e => e.Notes).HasMaxLength(500);
            entity.Property(e => e.CreatedAt).HasPrecision(0).HasDefaultValueSql("(sysdatetime())");

            entity.HasOne(d => d.Plan).WithMany(p => p.CareGroups)
                .HasForeignKey(d => d.PlanId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("FK_DailyCareGroups_Plans");

            entity.HasOne(d => d.Staff).WithMany(p => p.DailyCareGroups)
                .HasForeignKey(d => d.StaffId)
                .HasConstraintName("FK_DailyCareGroups_Users");
        });

        modelBuilder.Entity<CareGroupMember>(entity =>
        {
            entity.HasKey(e => e.GroupMemberId);

            entity.HasIndex(e => new { e.GroupId, e.ElderlyId }, "UQ_CareGroupMembers_Group_Elderly").IsUnique();
            entity.HasIndex(e => e.GroupId, "IX_CareGroupMembers_GroupId");
            entity.HasIndex(e => e.ElderlyId, "IX_CareGroupMembers_ElderlyId");

            entity.Property(e => e.GroupMemberId);
            entity.Property(e => e.Notes).HasMaxLength(500);
            entity.Property(e => e.AssignedAt).HasPrecision(0).HasDefaultValueSql("(sysdatetime())");

            entity.HasOne(d => d.Group).WithMany(p => p.Members)
                .HasForeignKey(d => d.GroupId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("FK_CareGroupMembers_Groups");

            entity.HasOne(d => d.Elderly).WithMany(p => p.CareGroupMembers)
                .HasForeignKey(d => d.ElderlyId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_CareGroupMembers_Elderly");
        });

        modelBuilder.Entity<ElderlyFamilyRelationship>(entity =>
        {
            entity.HasKey(e => new { e.ElderlyId, e.FamilyMemberId });

            entity.Property(e => e.CanReceiveNotifications).HasDefaultValue(true);
            entity.Property(e => e.CanViewCareLogs).HasDefaultValue(true);
            entity.Property(e => e.Relationship).HasMaxLength(50);

            entity.HasOne(d => d.Elderly).WithMany(p => p.ElderlyFamilyRelationships)
                .HasForeignKey(d => d.ElderlyId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_EFR_ElderlyMembers");

            entity.HasOne(d => d.FamilyMember).WithMany(p => p.ElderlyFamilyRelationships)
                .HasForeignKey(d => d.FamilyMemberId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_EFR_FamilyMembers");
        });

        modelBuilder.Entity<ElderlyMember>(entity =>
        {
            entity.HasKey(e => e.ElderlyId);

            entity.Property(e => e.ElderlyId);
            entity.Property(e => e.Address).HasMaxLength(500);
            entity.Property(e => e.CreatedAt)
                .HasPrecision(0)
                .HasDefaultValueSql("(sysdatetime())");
            entity.Property(e => e.FullName).HasMaxLength(150);
            entity.Property(e => e.Gender).HasMaxLength(20);
            entity.Property(e => e.EmergencyContactName).HasMaxLength(100);
            entity.Property(e => e.EmergencyContactPhone).HasMaxLength(20);
            entity.Property(e => e.ChronicConditions).HasMaxLength(200);
            entity.Property(e => e.Allergies).HasMaxLength(1000);
            entity.Property(e => e.MedicalHistory).HasMaxLength(1000);
            entity.Property(e => e.MobilityStatus).HasMaxLength(50).HasDefaultValue("Bình thường");
            entity.Property(e => e.CareNotes).HasMaxLength(1000);
            entity.Property(e => e.IsActive).HasDefaultValue(true);

        });

        modelBuilder.Entity<FamilyMember>(entity =>
        {
            entity.HasIndex(e => e.UserId, "UQ_FamilyMembers_UserId").IsUnique();

            entity.Property(e => e.FamilyMemberId);
            entity.Property(e => e.Address).HasMaxLength(500);
            entity.Property(e => e.EmergencyContact).HasMaxLength(20);

            entity.HasOne(d => d.User).WithOne(p => p.FamilyMember)
                .HasForeignKey<FamilyMember>(d => d.UserId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_FamilyMembers_Users");
        });

        modelBuilder.Entity<IncidentReport>(entity =>
        {
            entity.HasKey(e => e.IncidentId);

            entity.HasIndex(e => e.Status, "IX_IncidentReports_Status");

            entity.Property(e => e.IncidentId);
            entity.Property(e => e.IncidentType).HasMaxLength(100);
            entity.Property(e => e.OccurredAt).HasPrecision(0);
            entity.Property(e => e.ReportedAt)
                .HasPrecision(0)
                .HasDefaultValueSql("(sysdatetime())");
            entity.Property(e => e.ResolvedAt).HasPrecision(0);
            entity.Property(e => e.Severity).HasMaxLength(30);
            entity.Property(e => e.Status)
                .HasMaxLength(30)
                .HasDefaultValue("Open");
            entity.Property(e => e.IsSupplyConfirmed).HasDefaultValue(false);

            entity.HasOne(d => d.Elderly).WithMany(p => p.IncidentReports)
                .HasForeignKey(d => d.ElderlyId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_IncidentReports_Elderly");

            entity.HasOne(d => d.ReportedByNavigation).WithMany()
                .HasForeignKey(d => d.ReportedBy)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_IncidentReports_Users");
        });

        modelBuilder.Entity<Invoice>(entity =>
        {
            entity.HasKey(e => e.InvoiceId);

            entity.HasIndex(e => e.RegistrationId, "UQ_Invoices_RegistrationId").IsUnique();
            entity.HasIndex(e => e.InvoiceNo, "IX_Invoices_InvoiceNo");

            entity.Property(e => e.InvoiceNo).HasMaxLength(50);
            entity.Property(e => e.InvoiceVatNo).HasMaxLength(50);
            entity.Property(e => e.TotalAmount).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.Status).HasMaxLength(30).HasDefaultValue("Pending");
            entity.Property(e => e.IssuedAt).HasPrecision(0).HasDefaultValueSql("(sysdatetime())");
            entity.Property(e => e.DueAt).HasPrecision(0);

            entity.HasOne(e => e.Registration).WithMany(e => e.Invoices)
                .HasForeignKey(e => e.RegistrationId)
                .OnDelete(DeleteBehavior.NoAction)
                .HasConstraintName("FK_Invoices_ServiceRegistrations");
        });

        modelBuilder.Entity<MedicalSupply>(entity =>
        {
            entity.HasKey(e => e.SupplyId);

            entity.Property(e => e.SupplyId);
            entity.Property(e => e.CreatedAt)
                .HasPrecision(0)
                .HasDefaultValueSql("(sysdatetime())");
            entity.Property(e => e.IsActive).HasDefaultValue(true);
            entity.Property(e => e.MinimumStock).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.QuantityInStock).HasColumnType("decimal(18, 2)").HasDefaultValue(0m);
            entity.Property(e => e.SupplyName).HasMaxLength(200);
            entity.Property(e => e.Unit).HasMaxLength(50);

        });

        modelBuilder.Entity<MedicationPlan>(entity =>
        {
            entity.Property(e => e.MedicationPlanId);
            entity.Property(e => e.CreatedAt)
                .HasPrecision(0)
                .HasDefaultValueSql("(sysdatetime())");
            entity.Property(e => e.Dosage).HasMaxLength(100);
            entity.Property(e => e.Instructions).HasMaxLength(1000);
            entity.Property(e => e.IsActive).HasDefaultValue(true);
            entity.Property(e => e.MedicationName).HasMaxLength(200);
            entity.Property(e => e.ImageUrl).HasMaxLength(1000);
            entity.Property(e => e.ImagePublicId).HasMaxLength(300);

            entity.HasOne(d => d.Elderly).WithMany(p => p.MedicationPlans)
                .HasForeignKey(d => d.ElderlyId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_MedicationPlans_Elderly");
        });

        modelBuilder.Entity<MedicationRecord>(entity =>
        {
            entity.HasIndex(e => new { e.MedicationPlanId, e.ScheduledAt }, "IX_MedicationRecords_PlanScheduledAt");

            entity.Property(e => e.MedicationRecordId);
            entity.Property(e => e.Notes).HasMaxLength(1000);
            entity.Property(e => e.RecordedAt).HasPrecision(0);
            entity.Property(e => e.ScheduledAt).HasPrecision(0);
            // Legacy columns trên DB live (thường NOT NULL) — luôn set khi tạo record từ ScheduledAt.
            entity.Property(e => e.AdministeredDate);
            entity.Property(e => e.AdministeredTime).HasColumnType("time");
            entity.Property(e => e.Status)
                .HasMaxLength(30)
                .HasDefaultValue("Pending");

            entity.HasOne(d => d.MedicationPlan).WithMany(p => p.MedicationRecords)
                .HasForeignKey(d => d.MedicationPlanId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_MedicationRecords_Plans");

            entity.HasOne(d => d.Staff).WithMany()
                .HasForeignKey(d => d.StaffId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_MedicationRecords_Users");
        });

        modelBuilder.Entity<Notification>(entity =>
        {
            entity.HasIndex(e => new { e.UserId, e.IsRead, e.CreatedAt }, "IX_Notifications_UserReadCreated").IsDescending(false, false, true);

            entity.Property(e => e.NotificationId);
            entity.Property(e => e.CreatedAt)
                .HasPrecision(0)
                .HasDefaultValueSql("(sysdatetime())");
            entity.Property(e => e.NotificationType).HasMaxLength(50);
            entity.Property(e => e.RelatedEntityType).HasMaxLength(100);
            entity.Property(e => e.Title).HasMaxLength(200);

            entity.HasOne(d => d.User).WithMany(p => p.Notifications)
                .HasForeignKey(d => d.UserId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_Notifications_Users");
        });

        modelBuilder.Entity<Message>(entity =>
        {
            entity.HasKey(e => e.MessageId);

            entity.HasIndex(e => new { e.ConversationId, e.SentAt }, "IX_Messages_Conversation_SentAt");
            entity.HasIndex(e => e.SenderUserId, "IX_Messages_SenderUserId");

            entity.Property(e => e.Content).HasMaxLength(4000);
            entity.Property(e => e.SentAt).HasPrecision(0).HasDefaultValueSql("(sysdatetime())");
            entity.Property(e => e.ReadAt).HasPrecision(0);

            entity.HasOne(e => e.Conversation).WithMany(e => e.Messages)
                .HasForeignKey(e => e.ConversationId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("FK_Messages_Conversations");

            entity.HasOne(e => e.SenderUser).WithMany()
                .HasForeignKey(e => e.SenderUserId)
                .OnDelete(DeleteBehavior.NoAction)
                .HasConstraintName("FK_Messages_Users");
        });

        modelBuilder.Entity<PackageActivity>(entity =>
        {
            entity.Property(e => e.PackageActivityId);
            entity.Property(e => e.EndTime).HasPrecision(0);
            entity.Property(e => e.IsActive).HasDefaultValue(true);
            entity.Property(e => e.StartTime).HasPrecision(0);
            entity.Property(e => e.ActivityName).HasMaxLength(150);
            entity.Property(e => e.Purpose).HasMaxLength(500);
            entity.Property(e => e.CareType).HasMaxLength(30);
            entity.Property(e => e.PerformerRole).HasMaxLength(20);
            entity.Property(e => e.ConditionCode).HasMaxLength(30);
            entity.Property(e => e.Source).HasMaxLength(200);

            entity.HasOne(d => d.Package).WithMany(p => p.PackageActivities)
                .HasForeignKey(d => d.PackageId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_PackageActivities_Packages");
        });

        modelBuilder.Entity<Payment>(entity =>
        {
            entity.HasIndex(e => e.RegistrationId, "IX_Payments_RegistrationId");

            entity.Property(e => e.PaymentId);
            entity.Property(e => e.Amount).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.CreatedAt)
                .HasPrecision(0)
                .HasDefaultValueSql("(sysdatetime())");
            entity.Property(e => e.PaidAt).HasPrecision(0);
            entity.Property(e => e.PaymentMethod).HasMaxLength(100);
            entity.Property(e => e.PaymentStatus)
                .HasMaxLength(30)
                .HasDefaultValue("Pending");
            entity.Property(e => e.TransactionReference).HasMaxLength(200);
            entity.Property(e => e.InvoiceNo).HasMaxLength(50);
            entity.Property(e => e.InvoiceVatNo).HasMaxLength(50);

            entity.HasIndex(e => e.InvoiceId, "IX_Payments_InvoiceId");

            entity.HasOne(d => d.Registration).WithMany(p => p.Payments)
                .HasForeignKey(d => d.RegistrationId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_Payments_ServiceRegistrations");

            entity.HasOne(d => d.Invoice).WithMany(i => i.Payments)
                .HasForeignKey(d => d.InvoiceId)
                .OnDelete(DeleteBehavior.NoAction)
                .HasConstraintName("FK_Payments_Invoices");
        });

        modelBuilder.Entity<Role>(entity =>
        {
            entity.HasIndex(e => e.RoleName, "UQ_Roles_RoleName").IsUnique();

            entity.Property(e => e.Description).HasMaxLength(255);
            entity.Property(e => e.RoleName).HasMaxLength(50);
        });

        modelBuilder.Entity<ServicePackage>(entity =>
        {
            entity.HasKey(e => e.PackageId);

            entity.Property(e => e.PackageId);
            entity.Property(e => e.BillingPeriod).HasMaxLength(30);
            entity.Property(e => e.CreatedAt)
                .HasPrecision(0)
                .HasDefaultValueSql("(sysdatetime())");
            entity.Property(e => e.IsActive).HasDefaultValue(true);
            entity.Property(e => e.PackageName).HasMaxLength(100);
            entity.Property(e => e.Price).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.PricePerDay).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.PriceMonth3Days).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.PriceMonthFullWeek).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.Highlights).HasMaxLength(2000);
            entity.Property(e => e.IncludedServices).HasMaxLength(2000);
            entity.Property(e => e.TargetAudience).HasMaxLength(500);
            entity.Property(e => e.PricingNote).HasMaxLength(500);

        });

        modelBuilder.Entity<ServiceRegistration>(entity =>
        {
            entity.HasKey(e => e.RegistrationId);

            entity.HasIndex(e => e.ElderlyId, "IX_ServiceRegistrations_ElderlyId");

            entity.HasIndex(e => e.PackageId, "IX_ServiceRegistrations_PackageId");

            entity.HasIndex(e => new { e.RefundStatus, e.CancellationRequestedAt }, "IX_ServiceRegistrations_RefundStatus");

            entity.Property(e => e.RegistrationId);
            entity.Property(e => e.CreatedAt)
                .HasPrecision(0)
                .HasDefaultValueSql("(sysdatetime())");
            entity.Property(e => e.PriceAtPurchase).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.Status)
                .HasMaxLength(30)
                .HasDefaultValue("Pending");
            entity.Property(e => e.RegistrationCode).HasMaxLength(50);
            entity.Property(e => e.RegistrationType).HasMaxLength(30);
            entity.Property(e => e.MonthlyPattern).HasMaxLength(30);
            entity.Property(e => e.RoomType).HasMaxLength(30);
            entity.Property(e => e.SupportSurcharge).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.RoomSurcharge).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.TotalAmount).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.SelectedDatesJson).HasMaxLength(4000);
            entity.Property(e => e.AdditionalServicesAmount).HasColumnType("decimal(18, 2)").HasDefaultValue(0m);
            entity.Property(e => e.AdditionalServicesJson).HasMaxLength(4000);
            entity.Property(e => e.CancellationPolicyAcceptedAt).HasPrecision(0);
            entity.Property(e => e.CancellationRequestedAt).HasPrecision(0);
            entity.Property(e => e.CancellationReason).HasMaxLength(500);
            entity.Property(e => e.CancellationFeeAmount).HasColumnType("decimal(18, 2)").HasDefaultValue(0m);
            entity.Property(e => e.RefundAmount).HasColumnType("decimal(18, 2)").HasDefaultValue(0m);
            entity.Property(e => e.RefundStatus).HasMaxLength(30).HasDefaultValue("None");
            entity.Property(e => e.RefundCompletedAt).HasPrecision(0);
            entity.Property(e => e.RefundTransferReference).HasMaxLength(100);
            entity.Property(e => e.RefundBankName).HasMaxLength(120);
            entity.Property(e => e.RefundAccountName).HasMaxLength(120);
            entity.Property(e => e.RefundAccountNumber).HasMaxLength(34);

            entity.HasOne(d => d.Elderly).WithMany(p => p.ServiceRegistrations)
                .HasForeignKey(d => d.ElderlyId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_ServiceRegistrations_Elderly");

            entity.HasOne(d => d.Package).WithMany(p => p.ServiceRegistrations)
                .HasForeignKey(d => d.PackageId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_ServiceRegistrations_Package");
        });

        modelBuilder.Entity<StaffCareAssignment>(entity =>
        {
            entity.HasKey(e => e.AssignmentId);

            entity.HasIndex(e => new { e.PlanId, e.ElderlyId }, "UQ_StaffCareAssignments_Plan_Elderly").IsUnique();
            entity.HasIndex(e => new { e.PlanId, e.StaffId }, "IX_StaffCareAssignments_Plan_Staff");

            entity.Property(e => e.AssignmentId);
            entity.Property(e => e.Notes).HasMaxLength(500);
            entity.Property(e => e.CreatedAt).HasPrecision(0).HasDefaultValueSql("(sysdatetime())");

            entity.HasOne(d => d.Plan).WithMany(p => p.Assignments)
                .HasForeignKey(d => d.PlanId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("FK_StaffCareAssignments_Plans");

            entity.HasOne(d => d.Staff).WithMany(p => p.StaffCareAssignments)
                .HasForeignKey(d => d.StaffId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_StaffCareAssignments_Users");

            entity.HasOne(d => d.Elderly).WithMany(p => p.StaffCareAssignments)
                .HasForeignKey(d => d.ElderlyId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_StaffCareAssignments_Elderly");
        });

        modelBuilder.Entity<StaffSchedule>(entity =>
        {
            entity.HasKey(e => e.ScheduleId);

            entity.HasIndex(e => new { e.StaffId, e.WorkDate }, "UQ_StaffSchedules_Staff_Date").IsUnique();

            entity.HasIndex(e => e.StaffId, "IX_StaffSchedules_StaffId");

            entity.HasIndex(e => e.WorkDate, "IX_StaffSchedules_WorkDate");

            entity.Property(e => e.ScheduleId);
            entity.Property(e => e.IsWorking).HasDefaultValue(true);
            entity.Property(e => e.Availability).HasMaxLength(20).HasDefaultValue("Working");
            entity.Property(e => e.Note).HasMaxLength(500);
            entity.Property(e => e.CreatedAt)
                .HasPrecision(0)
                .HasDefaultValueSql("(sysdatetime())");

            entity.HasOne(d => d.Staff).WithMany(p => p.StaffSchedules)
                .HasForeignKey(d => d.StaffId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("FK_StaffSchedules_Users");
        });

        modelBuilder.Entity<SupplyTransaction>(entity =>
        {
            entity.HasIndex(e => new { e.SupplyId, e.OccurredAt }, "IX_SupplyTransactions_SupplyOccurredAt").IsDescending(false, true);

            entity.Property(e => e.SupplyTransactionId);
            entity.Property(e => e.Notes).HasMaxLength(1000);
            entity.Property(e => e.OccurredAt)
                .HasPrecision(0)
                .HasDefaultValueSql("(sysdatetime())");
            entity.Property(e => e.Quantity).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.TransactionType).HasMaxLength(30);

            entity.HasOne(d => d.RecordedByNavigation).WithMany(p => p.SupplyTransactions)
                .HasForeignKey(d => d.RecordedBy)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_SupplyTransactions_Users");

            entity.HasOne(d => d.Supply).WithMany(p => p.SupplyTransactions)
                .HasForeignKey(d => d.SupplyId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_SupplyTransactions_Supplies");
        });

        modelBuilder.Entity<User>(entity =>
        {
            entity.HasIndex(e => e.Email, "UQ_Users_Email").IsUnique();

            entity.Property(e => e.UserId);
            entity.Property(e => e.CreatedAt)
                .HasPrecision(0)
                .HasDefaultValueSql("(sysdatetime())");
            entity.Property(e => e.Email).HasMaxLength(256);
            entity.Property(e => e.FullName).HasMaxLength(150);
            entity.Property(e => e.IsActive).HasDefaultValue(true);
            entity.Property(e => e.PasswordHash).HasMaxLength(500);
            entity.Property(e => e.PhoneNumber).HasMaxLength(20);
            entity.Property(e => e.UpdatedAt).HasPrecision(0);

            entity.HasMany(d => d.Roles).WithMany(p => p.Users)
                .UsingEntity<Dictionary<string, object>>(
                    "UserRole",
                    r => r.HasOne<Role>().WithMany()
                        .HasForeignKey("RoleId")
                        .OnDelete(DeleteBehavior.ClientSetNull)
                        .HasConstraintName("FK_UserRoles_Roles"),
                    l => l.HasOne<User>().WithMany()
                        .HasForeignKey("UserId")
                        .OnDelete(DeleteBehavior.ClientSetNull)
                        .HasConstraintName("FK_UserRoles_Users"),
                    j =>
                    {
                        j.HasKey("UserId", "RoleId");
                        j.ToTable("UserRoles");
                    });
        });

        OnModelCreatingPartial(modelBuilder);
    }

    partial void OnModelCreatingPartial(ModelBuilder modelBuilder);
}
