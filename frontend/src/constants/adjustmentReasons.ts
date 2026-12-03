import type { AdjustmentReason } from '../types';

/** Lý do điều chỉnh tồn kho — giá trị khớp enum AdjustmentReason của backend. */
export const ADJUSTMENT_REASON_OPTIONS: { value: AdjustmentReason; label: string }[] = [
  { value: 'Damaged', label: 'Hư hỏng / Hỏng hóc' },
  { value: 'Lost', label: 'Mất mát / Thất thoát' },
  { value: 'Found', label: 'Phát hiện thừa / Tìm thấy' },
  { value: 'Expired', label: 'Hết hạn sử dụng' },
  { value: 'DataCorrection', label: 'Sửa lỗi số liệu / kiểm đếm' },
  { value: 'Other', label: 'Khác' },
];

export const ADJUSTMENT_REASON_LABELS: Record<AdjustmentReason, string> = {
  Damaged: 'Hư hỏng',
  Lost: 'Mất mát',
  Found: 'Phát hiện thừa',
  Expired: 'Hết hạn',
  DataCorrection: 'Sửa lỗi số liệu',
  Other: 'Khác',
};

/** Backend yêu cầu lý do tối thiểu 5 ký tự. */
export const ADJUSTMENT_REASON_RULES = [
  { required: true, message: 'Bắt buộc nhập lý do điều chỉnh' },
  { min: 5, message: 'Lý do phải có ít nhất 5 ký tự' },
  { max: 500, message: 'Lý do tối đa 500 ký tự' },
];
