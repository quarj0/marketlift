export function GET() {
  return new Response(process.env.MARKETLIFT_BUILD_ID, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "Cloudflare-CDN-Cache-Control": "no-store",
    },
  });
}
