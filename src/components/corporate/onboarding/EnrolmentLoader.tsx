import AuthHeader from "@/components/auth/AuthHeader";
import { AppLoader } from "@/components/ui/loader";

/**
 * The small loader shown before the business request form appears (designer, 2026-11-27): the page's backdrop and
 * header with one quiet spinner in the middle, on every screen width. It stands in for the route while it loads and
 * for the moment before the form knows the screen's width.
 */
export default function EnrolmentLoader() {
  return (
    <div data-auth-shell className="shell-backdrop flex min-h-dvh flex-col">
      <AuthHeader />
      <div className="flex flex-1 items-center justify-center text-muted-foreground">
        <AppLoader size={24} />
      </div>
    </div>
  );
}
