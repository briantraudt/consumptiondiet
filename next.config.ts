import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    const headers = [{key:"Cache-Control",value:"private, no-store"}, {key:"Referrer-Policy",value:"no-referrer"}, {key:"X-Robots-Tag",value:"noindex, nofollow"}];
    return [{source:"/scale",headers},{source:"/api/withings/:path*",headers}];
  },
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
