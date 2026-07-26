const uploadImage = async (file) => {
  const token = localStorage.getItem('notion_token');
  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch('/api/upload/image', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Upload failed');
  return data.data.url;
};

export default uploadImage;
