/** @type {import('next').NextConfig} */
const nextConfig = {
  // Enables forbidden() and app/forbidden.tsx (the 403 page).
  experimental: { authInterrupts: true },
  // The locator streams in after the page shell. nginx buffers proxied
  // responses by default, which would hold the shell back until the stream
  // ends; this header tells it to pass chunks through as they arrive.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Accel-Buffering", value: "no" }],
      },
    ]
  },
  images: {
    localPatterns: [
      {
        pathname: "/assets/**",
      },
    ],
  },
}

export default nextConfig
