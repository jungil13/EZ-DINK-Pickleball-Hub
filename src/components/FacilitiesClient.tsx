"use client";

import { useState, useEffect, useMemo } from "react";
import {
  X,
  ChevronLeft,
  ChevronRight,
  Play,
  ImageIcon,
  Video as VideoIcon,
  Star,
} from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type {
  FacilityCategory,
  FacilityImage,
  FacilityVideo,
} from "@/types/database";

interface FacilitiesClientProps {
  initialImages: FacilityImage[];
  initialVideos: FacilityVideo[];
}

const CATEGORIES: Array<"All" | FacilityCategory> = [
  "All",
  "Courts",
  "Facilities",
  "Events",
  "Activities",
  "Other",
];

function getEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtube.com")) {
      const v = u.searchParams.get("v");
      return v ? `https://www.youtube.com/embed/${v}` : null;
    }
    if (u.hostname === "youtu.be") {
      const id = u.pathname.replace("/", "");
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (u.hostname.includes("vimeo.com")) {
      const id = u.pathname.split("/").filter(Boolean)[0];
      return id ? `https://player.vimeo.com/video/${id}` : null;
    }
  } catch {
    return null;
  }
  return null;
}

export default function FacilitiesClient({
  initialImages,
  initialVideos,
}: FacilitiesClientProps) {
  const [images, setImages] = useState<FacilityImage[]>(initialImages);
  const [videos, setVideos] = useState<FacilityVideo[]>(initialVideos);
  const [activeCategory, setActiveCategory] = useState<
    "All" | FacilityCategory
  >("All");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Realtime updates for facility_images & facility_videos
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();

    const channel = supabase
      .channel("public-facilities-updates")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "facility_images" },
        async () => {
          const { data } = await supabase
            .from("facility_images")
            .select("*")
            .eq("is_published", true)
            .order("display_order");
          if (data) setImages(data as FacilityImage[]);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "facility_videos" },
        async () => {
          const { data } = await supabase
            .from("facility_videos")
            .select("*")
            .eq("is_published", true)
            .order("display_order");
          if (data) setVideos(data as FacilityVideo[]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const filteredImages = useMemo(() => {
    if (activeCategory === "All") return images;
    return images.filter((img) => img.category === activeCategory);
  }, [images, activeCategory]);

  const filteredVideos = useMemo(() => {
    if (activeCategory === "All") return videos;
    return videos.filter((vid) => vid.category === activeCategory);
  }, [videos, activeCategory]);

  // Keyboard navigation for lightbox
  useEffect(() => {
    if (lightboxIndex === null) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setLightboxIndex(null);
      if (e.key === "ArrowRight") {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % filteredImages.length
        );
      }
      if (e.key === "ArrowLeft") {
        setLightboxIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + filteredImages.length) % filteredImages.length
        );
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIndex, filteredImages.length]);

  const activeLightboxImage =
    lightboxIndex !== null ? filteredImages[lightboxIndex] : null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-16">
      {/* Category Filter */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => {
              setActiveCategory(cat);
              setLightboxIndex(null);
            }}
            className={`px-5 py-2.5 rounded-full text-base font-bold transition-all ${
              activeCategory === cat
                ? "bg-[#1D4ED8] text-white shadow-sm"
                : "bg-white text-stone-700 border border-stone-200 hover:border-[#1D4ED8]"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* B. COURT & FACILITY IMAGE GALLERY */}
      <section data-aos="fade-up">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 rounded-xl bg-blue-100 text-[#1D4ED8]">
            <ImageIcon className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F2557]">
              Court & Facility Gallery
            </h2>
            <p className="text-base text-stone-600">
              Click any photo to view it in full size.
            </p>
          </div>
        </div>

        {filteredImages.length === 0 ? (
          <div className="bg-white rounded-3xl border border-stone-200 p-12 text-center text-stone-500 text-lg">
            No published photos in this category yet. Administrators can upload
            and publish photos from the Admin Panel.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredImages.map((img, index) => (
              <button
                key={img.id}
                type="button"
                onClick={() => setLightboxIndex(index)}
                className="group relative bg-white rounded-3xl overflow-hidden border border-stone-200 shadow-sm hover:shadow-xl transition-all text-left focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100">
                  <img
                    src={img.image_url}
                    alt={img.title}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  {img.is_featured && (
                    <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#93C5FD] text-[#0F2557] text-xs font-extrabold shadow">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      Featured
                    </span>
                  )}
                  <span className="absolute top-3 right-3 px-3 py-1 rounded-full bg-[#0F2557]/85 text-white text-xs font-bold backdrop-blur-xs">
                    {img.category}
                  </span>
                </div>
                <div className="p-5">
                  <h3 className="text-lg font-extrabold text-[#0F2557] group-hover:text-[#1D4ED8] transition-colors">
                    {img.title}
                  </h3>
                  {img.description && (
                    <p className="text-sm sm:text-base text-stone-600 mt-1 line-clamp-2">
                      {img.description}
                    </p>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* C. VIDEO GALLERY */}
      <section data-aos="fade-up">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 rounded-xl bg-blue-100 text-[#1D4ED8]">
            <VideoIcon className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F2557]">
              Video Tours & Highlights
            </h2>
            <p className="text-base text-stone-600">
              Watch court walkthroughs, gameplay, and community events.
            </p>
          </div>
        </div>

        {filteredVideos.length === 0 ? (
          <div className="bg-white rounded-3xl border border-stone-200 p-12 text-center text-stone-500 text-lg">
            No published videos in this category yet. Administrators can upload
            or link videos from the Admin Panel.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {filteredVideos.map((vid) => {
              const embedUrl = getEmbedUrl(vid.video_url);
              return (
                <div
                  key={vid.id}
                  className="bg-white rounded-3xl overflow-hidden border border-stone-200 shadow-sm"
                >
                  <div className="relative aspect-video bg-stone-900">
                    {embedUrl ? (
                      <iframe
                        src={embedUrl}
                        title={vid.title}
                        loading="lazy"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="w-full h-full"
                      />
                    ) : (
                      <video
                        src={vid.video_url}
                        poster={vid.thumbnail_url || undefined}
                        controls
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <div className="p-5 sm:p-6">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 text-[#1D4ED8] text-xs font-bold">
                        <Play className="w-3.5 h-3.5" />
                        {vid.category}
                      </span>
                    </div>
                    <h3 className="text-xl font-extrabold text-[#0F2557]">
                      {vid.title}
                    </h3>
                    {vid.description && (
                      <p className="text-base text-stone-600 mt-1.5">
                        {vid.description}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Lightbox Modal */}
      {activeLightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxIndex(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            aria-label="Close lightbox"
            className="absolute top-5 right-5 p-3 rounded-full bg-white/10 hover:bg-white/25 text-white transition-colors"
          >
            <X className="w-7 h-7" />
          </button>

          {filteredImages.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex(
                    (lightboxIndex! - 1 + filteredImages.length) %
                      filteredImages.length
                  );
                }}
                aria-label="Previous image"
                className="absolute left-4 sm:left-8 p-3 rounded-full bg-white/10 hover:bg-white/25 text-white transition-colors"
              >
                <ChevronLeft className="w-7 h-7" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex(
                    (lightboxIndex! + 1) % filteredImages.length
                  );
                }}
                aria-label="Next image"
                className="absolute right-4 sm:right-8 p-3 rounded-full bg-white/10 hover:bg-white/25 text-white transition-colors"
              >
                <ChevronRight className="w-7 h-7" />
              </button>
            </>
          )}

          <div
            className="max-w-5xl w-full bg-[#0F2557] rounded-3xl overflow-hidden shadow-2xl border border-white/15"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative max-h-[75vh] bg-black flex items-center justify-center">
              <img
                src={activeLightboxImage.image_url}
                alt={activeLightboxImage.title}
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
            <div className="p-5 sm:p-6 text-white">
              <span className="inline-block px-3 py-1 rounded-full bg-[#93C5FD] text-[#0F2557] text-xs font-extrabold mb-2">
                {activeLightboxImage.category}
              </span>
              <h3 className="text-xl sm:text-2xl font-extrabold">
                {activeLightboxImage.title}
              </h3>
              {activeLightboxImage.description && (
                <p className="text-stone-300 text-base mt-1">
                  {activeLightboxImage.description}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
