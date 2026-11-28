import { useState } from 'react';
import { App, Avatar, Button, Space, Upload } from 'antd';
import { DeleteOutlined, UploadOutlined, UserOutlined } from '@ant-design/icons';
import { imageSrc, uploadImage, validateImage, IMAGE_ACCEPT } from '../utils/image';

interface Props {
  value?: string | null;
  onChange?: (url: string | null) => void;
  size?: number;
}

/** Form control: uploads a picture and holds its URL (e.g. a user's avatar). */
export default function ImageInput({ value, onChange, size = 72 }: Props) {
  const { message } = App.useApp();
  const [uploading, setUploading] = useState(false);

  const handle = async (file: File) => {
    const invalid = validateImage(file);
    if (invalid) { message.error(invalid); return false; }
    setUploading(true);
    try {
      onChange?.(await uploadImage(file));
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Upload ảnh thất bại');
    } finally {
      setUploading(false);
    }
    return false;
  };

  return (
    <Space align="center" size={16}>
      <Avatar size={size} src={imageSrc(value)} icon={<UserOutlined />} />
      <Space direction="vertical" size={4}>
        <Upload accept={IMAGE_ACCEPT} showUploadList={false} beforeUpload={handle}>
          <Button icon={<UploadOutlined />} loading={uploading}>{value ? 'Đổi ảnh' : 'Tải ảnh lên'}</Button>
        </Upload>
        {value && <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => onChange?.(null)}>Xóa ảnh</Button>}
      </Space>
    </Space>
  );
}
