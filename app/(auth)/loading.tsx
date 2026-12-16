import { Loader } from "@razzui/ui/feedback/Loader";

export default function Loading() {
  return (
    <div className="flex min-h-svh w-full items-center justify-center">
      <Loader kind="spinner" size="lg" tone="muted" label="Loading" delay={200} />
    </div>
  );
}
