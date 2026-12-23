import { Loader2 } from "lucide-react";

export default function Loading() {
  return (
    <div className="fixed inset-0 z-50 bg-[#F8FAFC]/80 backdrop-blur-xs flex flex-col items-center justify-center gap-3">
      <div className="w-12 h-12 rounded-2xl bg-[#0F2557] text-white flex items-center justify-center shadow-lg">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
      <p className="text-xs font-extrabold tracking-[0.2em] uppercase text-[#0F2557]">
        Loading...
      </p>
    </div>
  );
}
