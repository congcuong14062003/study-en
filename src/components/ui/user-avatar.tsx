"use client";

import { useState } from "react";
import { initials } from "@/lib/utils";

export function UserAvatar({
  image,
  name,
}: {
  image?: string | null;
  name?: string | null;
}) {
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const displayName = name?.trim() || "Học viên";

  return (
    <span className="avatar" role="img" aria-label={`Ảnh đại diện của ${displayName}`}>
      {image && image !== failedImage ? (
        <img
          src={image}
          alt=""
          width={44}
          height={44}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailedImage(image)}
        />
      ) : (
        initials(displayName)
      )}
    </span>
  );
}
