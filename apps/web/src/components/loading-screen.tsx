import { IMAGES } from "../lib/images";

// Shown only while a real request or navigation is in progress.
export function LoadingScreen({ message }: { message: string }) {
  return (
    <div className="loading-screen" role="status" aria-live="polite">
      <img {...IMAGES.ocsCrest} alt="" />
      <span className="loading-bar" aria-hidden="true" />
      <p>{message}</p>
    </div>
  );
}
