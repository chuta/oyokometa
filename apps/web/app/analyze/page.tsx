import { AnalyzeForm } from "@/components/AnalyzeForm";

export default function AnalyzePage() {
  return (
    <div className="page">
      <p className="kicker">Analyze</p>
      <h1 className="text-4xl mb-3">Analyze a file</h1>
      <p className="text-muted mb-8">
        One still image or a single-page PDF. We separate verified facts from technical signals and
        inference. Missing metadata is not evidence of AI generation or deception.
      </p>
      <AnalyzeForm />
    </div>
  );
}
