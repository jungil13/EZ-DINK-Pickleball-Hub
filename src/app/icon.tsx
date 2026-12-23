import { ImageResponse } from "next/og";
import fs from "fs";
import path from "path";

export const size = {
  width: 64,
  height: 64,
};
export const contentType = "image/png";

export default async function Icon() {
  const logoPath = path.join(
    process.cwd(),
    "public",
    "images",
    "ez-dink-logo.jpg"
  );
  const logoBuffer = fs.readFileSync(logoPath);
  const base64Logo = `data:image/jpeg;base64,${logoBuffer.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: "9999px",
          overflow: "hidden",
          background: "transparent",
        }}
      >
        <img
          src={base64Logo}
          alt="EZ DINK"
          width={64}
          height={64}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            borderRadius: "9999px",
          }}
        />
      </div>
    ),
    {
      ...size,
    }
  );
}
