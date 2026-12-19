import { useEffect, useState, type ImgHTMLAttributes } from "react";
import { signedUploadUrl } from "@/lib/supabase/storage";

export function UploadImage({ src, ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let active = true;
    setUrl("");
    const refresh = async () => {
      const next = src ? await signedUploadUrl(src) : "";
      if (active) setUrl(next);
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 50 * 60 * 1000);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [src]);
  return url ? <img {...props} src={url} /> : null;
}
