namespace DayCareElderlyService.BLL.Services.Interfaces;

/// <summary>
/// Lưu ảnh lên dịch vụ ngoài (Cloudinary). publicId do BE tự đặt để xoá lại được.
/// </summary>
public interface IImageStorageService
{
    bool IsConfigured { get; }

    /// <summary>Upload ảnh, trả về link https của ảnh</summary>
    Task<string> UploadAsync(Stream content, string fileName, string publicId);

    /// <summary>Upload video (Cloudinary resource_type = video), trả về link https + thời lượng (giây)</summary>
    Task<(string Url, double DurationSec)> UploadVideoAsync(Stream content, string fileName, string publicId);

    Task DeleteAsync(string publicId);

    /// <summary>Xoá video trên Cloudinary (video phải xoá với resource_type = video)</summary>
    Task DeleteVideoAsync(string publicId);

    /// <summary>publicId đầy đủ (gồm thư mục gốc) của ảnh care log</summary>
    string CareLogPhotoPublicId(int photoId);

    /// <summary>publicId đầy đủ của ảnh kế hoạch thuốc</summary>
    string MedicationPlanImagePublicId(int planId);
}
