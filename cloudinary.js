const cloudinaryConfig = {
  cloudName: "deqadda2e",
  uploadPreset: "edimedibridge"
};

export async function uploadProductImage(file) {
  const { cloudName, uploadPreset } = cloudinaryConfig;
  if (!cloudName || cloudName === "YOUR_CLOUDINARY_CLOUD_NAME" ||
      !uploadPreset || uploadPreset === "YOUR_UNSIGNED_UPLOAD_PRESET") {
    throw new Error("Configure your Cloudinary cloud name and unsigned upload preset in cloudinary.js first.");
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(cloudName)) {
    throw new Error("The Cloudinary cloud name in cloudinary.js is invalid.");
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", uploadPreset);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
    method: "POST",
    body: formData
  });
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error?.message || "Cloudinary could not upload this image.");
  }
  if (typeof result.secure_url !== "string" ||
      !result.secure_url.startsWith(`https://res.cloudinary.com/${cloudName}/`)) {
    throw new Error("Cloudinary returned an invalid image URL.");
  }
  return result.secure_url;
}
