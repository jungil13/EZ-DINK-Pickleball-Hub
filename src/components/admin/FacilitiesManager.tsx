"use client";

import { useState } from "react";
import {
  Upload,
  Trash2,
  Star,
  Eye,
  EyeOff,
  Plus,
  Image as ImageIcon,
  Video as VideoIcon,
  Save,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type {
  FacilityCategory,
  FacilityImage,
  FacilityVideo,
} from "@/types/database";

const CATEGORIES: FacilityCategory[] = [
  "Courts",
  "Facilities",
  "Events",
  "Activities",
  "Other",
];

export default function FacilitiesManager({
  initialImages,
  initialVideos,
}: {
  initialImages: FacilityImage[];
  initialVideos: FacilityVideo[];
}) {
  const [images, setImages] = useState<FacilityImage[]>(initialImages);
  const [videos, setVideos] = useState<FacilityVideo[]>(initialVideos);

  // Image upload state
  const [imgTitle, setImgTitle] = useState("");
  const [imgDesc, setImgDesc] = useState("");
  const [imgCategory, setImgCategory] = useState<FacilityCategory>("Courts");
  const [imgFiles, setImgFiles] = useState<File[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);

  // Video upload / link state
  const [vidTitle, setVidTitle] = useState("");
  const [vidDesc, setVidDesc] = useState("");
  const [vidCategory, setVidCategory] = useState<FacilityCategory>("Courts");
  const [vidUrl, setVidUrl] = useState("");
  const [vidFile, setVidFile] = useState<File | null>(null);
  const [thumbUrl, setThumbUrl] = useState("");
  const [uploadingVideo, setUploadingVideo] = useState(false);

  async function handleImageUpload(e: React.FormEvent) {
    e.preventDefault();
    if (imgFiles.length === 0) return;
    setUploadingImages(true);
    const supabase = createClient();

    const added: FacilityImage[] = [];
    for (let i = 0; i < imgFiles.length; i++) {
      const file = imgFiles[i];
      const ext = file.name.split(".").pop() || "jpg";
      const path = `images/${Date.now()}-${i}.${ext}`;

      const { error: upErr } = await supabase.storage
        .from("facility-media")
        .upload(path, file);

      if (!upErr) {
        const { data: pub } = supabase.storage
          .from("facility-media")
          .getPublicUrl(path);

        const { data: row } = await supabase
          .from("facility_images")
          .insert({
            title:
              imgTitle.trim() || file.name.replace(/\.[^/.]+$/, ""),
            description: imgDesc.trim(),
            image_url: pub.publicUrl,
            storage_path: path,
            category: imgCategory,
            display_order: images.length + added.length + 1,
            is_featured: false,
            is_published: true,
          })
          .select()
          .single();

        if (row) added.push(row as FacilityImage);
      }
    }

    setImages((prev) => [...prev, ...added]);
    setImgFiles([]);
    setImgTitle("");
    setImgDesc("");
    setUploadingImages(false);
  }

  async function updateImage(img: FacilityImage) {
    const supabase = createClient();
    await supabase
      .from("facility_images")
      .update({
        title: img.title,
        description: img.description,
        category: img.category,
        display_order: img.display_order,
        is_featured: img.is_featured,
        is_published: img.is_published,
      })
      .eq("id", img.id);
  }

  async function deleteImage(img: FacilityImage) {
    const supabase = createClient();
    if (img.storage_path) {
      await supabase.storage
        .from("facility-media")
        .remove([img.storage_path]);
    }
    await supabase.from("facility_images").delete().eq("id", img.id);
    setImages((prev) => prev.filter((i) => i.id !== img.id));
  }

  async function handleVideoAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!vidTitle.trim() || (!vidUrl.trim() && !vidFile)) return;
    setUploadingVideo(true);
    const supabase = createClient();

    let finalUrl = vidUrl.trim();
    let storagePath = "";

    if (vidFile) {
      const ext = vidFile.name.split(".").pop() || "mp4";
      storagePath = `videos/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("facility-media")
        .upload(storagePath, vidFile);

      if (!upErr) {
        const { data: pub } = supabase.storage
          .from("facility-media")
          .getPublicUrl(storagePath);
        finalUrl = pub.publicUrl;
      }
    }

    if (finalUrl) {
      const { data: row } = await supabase
        .from("facility_videos")
        .insert({
          title: vidTitle.trim(),
          description: vidDesc.trim(),
          video_url: finalUrl,
          storage_path: storagePath,
          thumbnail_url: thumbUrl.trim(),
          category: vidCategory,
          display_order: videos.length + 1,
          is_published: true,
        })
        .select()
        .single();

      if (row) setVideos((prev) => [...prev, row as FacilityVideo]);
    }

    setVidTitle("");
    setVidDesc("");
    setVidUrl("");
    setVidFile(null);
    setThumbUrl("");
    setUploadingVideo(false);
  }

  async function updateVideo(vid: FacilityVideo) {
    const supabase = createClient();
    await supabase
      .from("facility_videos")
      .update({
        title: vid.title,
        description: vid.description,
        category: vid.category,
        display_order: vid.display_order,
        is_published: vid.is_published,
      })
      .eq("id", vid.id);
  }

  async function deleteVideo(vid: FacilityVideo) {
    const supabase = createClient();
    if (vid.storage_path) {
      await supabase.storage
        .from("facility-media")
        .remove([vid.storage_path]);
    }
    await supabase.from("facility_videos").delete().eq("id", vid.id);
    setVideos((prev) => prev.filter((v) => v.id !== vid.id));
  }

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#163020]">
          Facilities & Gallery Management
        </h1>
        <p className="text-stone-600 mt-1">
          Upload photos and videos, organize by category, and publish directly
          to the public Facilities page.
        </p>
      </div>

      {/* IMAGE MANAGEMENT */}
      <section className="bg-white rounded-2xl border border-stone-200 p-6 space-y-6">
        <div className="flex items-center gap-2.5">
          <ImageIcon className="w-5 h-5 text-[#15803D]" />
          <h2 className="text-xl font-extrabold text-[#163020]">
            Image Gallery Manager
          </h2>
        </div>

        <form
          onSubmit={handleImageUpload}
          className="bg-stone-50 rounded-2xl border border-stone-200 p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <input
              type="text"
              placeholder="Image Title (optional for batch)"
              value={imgTitle}
              onChange={(e) => setImgTitle(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm"
            />
            <select
              value={imgCategory}
              onChange={(e) =>
                setImgCategory(e.target.value as FacilityCategory)
              }
              className="px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Short caption / description"
              value={imgDesc}
              onChange={(e) => setImgDesc(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-stone-300 hover:border-[#15803D] text-sm font-bold cursor-pointer">
              <Upload className="w-4 h-4 text-[#15803D]" />
              {imgFiles.length > 0
                ? `${imgFiles.length} image(s) selected`
                : "Select Images (Multiple Supported)"}
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) =>
                  setImgFiles(Array.from(e.target.files ?? []))
                }
                className="hidden"
              />
            </label>

            <button
              type="submit"
              disabled={uploadingImages || imgFiles.length === 0}
              className="inline-flex items-center gap-2 bg-[#15803D] hover:bg-[#166534] disabled:opacity-50 text-white font-bold px-6 py-2.5 rounded-xl text-sm"
            >
              <Plus className="w-4 h-4" />
              {uploadingImages ? "Uploading..." : "Upload & Publish Images"}
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {images.map((img) => (
            <div
              key={img.id}
              className="rounded-2xl border border-stone-200 overflow-hidden bg-white flex flex-col"
            >
              <div className="relative aspect-[4/3] bg-stone-100">
                <img
                  src={img.image_url}
                  alt={img.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4 space-y-2.5 flex-1">
                <input
                  type="text"
                  value={img.title}
                  onChange={(e) =>
                    setImages((prev) =>
                      prev.map((x) =>
                        x.id === img.id ? { ...x, title: e.target.value } : x
                      )
                    )
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 text-sm font-bold"
                />
                <input
                  type="text"
                  value={img.description}
                  placeholder="Caption..."
                  onChange={(e) =>
                    setImages((prev) =>
                      prev.map((x) =>
                        x.id === img.id
                          ? { ...x, description: e.target.value }
                          : x
                      )
                    )
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 text-xs"
                />
                <div className="flex gap-2">
                  <select
                    value={img.category}
                    onChange={(e) =>
                      setImages((prev) =>
                        prev.map((x) =>
                          x.id === img.id
                            ? {
                                ...x,
                                category: e.target.value as FacilityCategory,
                              }
                            : x
                        )
                      )
                    }
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    value={img.display_order}
                    onChange={(e) =>
                      setImages((prev) =>
                        prev.map((x) =>
                          x.id === img.id
                            ? { ...x, display_order: Number(e.target.value) }
                            : x
                        )
                      )
                    }
                    className="w-16 px-2 py-1.5 rounded-lg border border-stone-300 text-xs"
                    title="Display order"
                  />
                </div>
              </div>
              <div className="px-4 py-3 bg-stone-50 border-t border-stone-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...img, is_featured: !img.is_featured };
                      setImages((prev) =>
                        prev.map((x) => (x.id === img.id ? next : x))
                      );
                      updateImage(next);
                    }}
                    title="Feature image"
                    className={`p-1.5 rounded-lg border ${
                      img.is_featured
                        ? "bg-amber-100 border-amber-300 text-amber-700"
                        : "bg-white border-stone-200 text-stone-400"
                    }`}
                  >
                    <Star className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...img, is_published: !img.is_published };
                      setImages((prev) =>
                        prev.map((x) => (x.id === img.id ? next : x))
                      );
                      updateImage(next);
                    }}
                    title={img.is_published ? "Published" : "Hidden"}
                    className={`p-1.5 rounded-lg border ${
                      img.is_published
                        ? "bg-green-100 border-green-300 text-[#15803D]"
                        : "bg-white border-stone-200 text-stone-400"
                    }`}
                  >
                    {img.is_published ? (
                      <Eye className="w-4 h-4" />
                    ) : (
                      <EyeOff className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateImage(img)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#163020] text-white text-xs font-bold"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteImage(img)}
                    className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* VIDEO MANAGEMENT */}
      <section className="bg-white rounded-2xl border border-stone-200 p-6 space-y-6">
        <div className="flex items-center gap-2.5">
          <VideoIcon className="w-5 h-5 text-[#15803D]" />
          <h2 className="text-xl font-extrabold text-[#163020]">
            Video Gallery Manager
          </h2>
        </div>

        <form
          onSubmit={handleVideoAdd}
          className="bg-stone-50 rounded-2xl border border-stone-200 p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <input
              type="text"
              required
              placeholder="Video Title"
              value={vidTitle}
              onChange={(e) => setVidTitle(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm"
            />
            <select
              value={vidCategory}
              onChange={(e) =>
                setVidCategory(e.target.value as FacilityCategory)
              }
              className="px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Short description"
              value={vidDesc}
              onChange={(e) => setVidDesc(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="url"
              placeholder="External Video URL (YouTube, Vimeo, or MP4 link)"
              value={vidUrl}
              onChange={(e) => setVidUrl(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm"
            />
            <input
              type="url"
              placeholder="Thumbnail Image URL (optional)"
              value={thumbUrl}
              onChange={(e) => setThumbUrl(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-stone-300 text-sm font-bold cursor-pointer">
              <Upload className="w-4 h-4 text-[#15803D]" />
              {vidFile
                ? vidFile.name
                : "Or Upload Video File (MP4/WebM up to 50MB)"}
              <input
                type="file"
                accept="video/mp4,video/webm"
                onChange={(e) => setVidFile(e.target.files?.[0] ?? null)}
                className="hidden"
              />
            </label>

            <button
              type="submit"
              disabled={uploadingVideo}
              className="inline-flex items-center gap-2 bg-[#15803D] hover:bg-[#166534] text-white font-bold px-6 py-2.5 rounded-xl text-sm"
            >
              <Plus className="w-4 h-4" />
              {uploadingVideo ? "Saving Video..." : "Add Video"}
            </button>
          </div>
        </form>

        <div className="divide-y divide-stone-100">
          {videos.map((vid) => (
            <div
              key={vid.id}
              className="py-4 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-1 flex-1 min-w-[220px]">
                <div className="font-bold text-[#163020]">{vid.title}</div>
                <div className="text-xs text-stone-500 truncate max-w-md">
                  {vid.category} • {vid.video_url}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...vid, is_published: !vid.is_published };
                    setVideos((prev) =>
                      prev.map((v) => (v.id === vid.id ? next : v))
                    );
                    updateVideo(next);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                    vid.is_published
                      ? "bg-green-100 text-[#15803D]"
                      : "bg-stone-200 text-stone-600"
                  }`}
                >
                  {vid.is_published ? "Published" : "Unpublished"}
                </button>
                <button
                  type="button"
                  onClick={() => deleteVideo(vid)}
                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
