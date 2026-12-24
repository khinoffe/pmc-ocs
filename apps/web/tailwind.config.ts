import type { Config } from "tailwindcss";
const config: Config = { content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"], theme: { extend: { colors: { pmc: { canvas:"#F4F5F1", forest:"#253C32", deep:"#172A22", gold:"#C5A45B", ink:"#18221D", muted:"#68746D" } }, boxShadow: { institutional:"0 18px 50px rgba(23,42,34,.08)" } } }, plugins: [] };
export default config;
