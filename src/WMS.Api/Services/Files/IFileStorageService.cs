using WMS.Api.Dtos.Files;
using WMS.Api.Models.Documents;

namespace WMS.Api.Services.Files;

public interface IFileStorageService
{
    Task<UploadFileResponse> UploadAvatarAsync(UploadAvatarRequest request, int? userId, CancellationToken cancellationToken);

    Task<UploadFileResponse> UploadDocumentAsync(UploadDocumentRequest request, int? userId, CancellationToken cancellationToken);

    Task<IReadOnlyList<DocumentAttachmentResponse>> ListDocumentAttachmentsAsync(
        WarehouseDocumentType type, int id, CancellationToken cancellationToken);

    Task<IReadOnlyList<DocumentAttachmentResponse>> ListAllAsync(CancellationToken cancellationToken);

    Task<FileDownloadInfo> GetFileDownloadAsync(Guid fileId, int userId, CancellationToken cancellationToken);

    /// <summary>Opens an uploaded picture (avatar / product image) for anonymous display; null when the file is not a picture.</summary>
    Task<FileDownloadInfo?> GetPublicImageAsync(Guid fileId, CancellationToken cancellationToken);

    Task DeleteFileAsync(Guid fileId, int userId, CancellationToken cancellationToken);
}
