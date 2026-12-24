/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  transpilePackages: ["@pmc-ocs/shared"]
};

export default nextConfig;
