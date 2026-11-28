using System.ComponentModel.DataAnnotations;
using WMS.Api.Validators;

namespace WMS.Api.Dtos;

/// <summary>Payload for updating a product.</summary>
public sealed record UpdateProductRequest
{
    [Required, StringLength(50)]
    public required string Sku { get; init; }

    [Required, StringLength(200)]
    public required string Name { get; init; }

    [StringLength(1000)]
    public string? Description { get; init; }

    [Required, StringLength(100)]
    public required string Category { get; init; }

    [Required, StringLength(50)]
    public required string UnitOfMeasure { get; init; }

    /// <summary>Main supplier; null = none. Must exist and be active when set or changed.</summary>
    [Range(1, int.MaxValue)]
    public int? SupplierId { get; init; }

    /// <summary>Product picture URL; null or empty = no picture.</summary>
    [StringLength(500)]
    public string? ImageUrl { get; init; }

    [MoneyAmount]
    public decimal SalePrice { get; init; }

    public required bool IsActive { get; init; }
}
