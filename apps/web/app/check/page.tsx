import { AnalyzeForm } from "@/components/AnalyzeForm";

export default function CheckPage() {
  return (
    <div className="page page-narrow">
      <p className="kicker">Election mode</p>
      <h1 className="text-3xl mb-2">Check a file</h1>
      <p className="text-muted mb-8">
        The same evidence engine as Analyze, for a still image or a single-page PDF. No party,
        candidate, or claim-level logic. Share a result after you sign in.
      </p>
      <AnalyzeForm />
    </div>
  );
}
