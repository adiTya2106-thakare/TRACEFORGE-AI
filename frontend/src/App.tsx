import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { StudioLayout } from "./components/StudioLayout";
import { TraceProvider } from "./context/TraceContext";
import { IntegrationsPage } from "./pages/IntegrationsPage";
import { InvestigationDetailPage } from "./pages/InvestigationDetailPage";
import { InvestigationsListPage } from "./pages/InvestigationsListPage";
import { JudgeDemoPage } from "./pages/JudgeDemoPage";
import { LandingPage } from "./pages/LandingPage";
import { MarketsPage } from "./pages/MarketsPage";
import { OverviewPage } from "./pages/OverviewPage";
import { PatternIntelligencePage } from "./pages/PatternIntelligencePage";
import { ReplayLabPage } from "./pages/ReplayLabPage";
import { ReportsPage } from "./pages/ReportsPage";
import { ScenarioLabPage } from "./pages/ScenarioLabPage";
import { SettingsPage } from "./pages/SettingsPage";
import { SignalGuardPage } from "./pages/SignalGuardPage";
import { TimelineExplorerPage } from "./pages/TimelineExplorerPage";
import { TraceDetailPage } from "./pages/TraceDetailPage";
import { TracesPage } from "./pages/TracesPage";

export const App: React.FC = () => {
  return (
    <TraceProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />

          <Route path="/app" element={<StudioLayout />}>
            <Route index element={<OverviewPage />} />
            <Route path="markets" element={<MarketsPage />} />
            <Route path="guard" element={<SignalGuardPage />} />
            <Route path="traces" element={<TracesPage />} />
            <Route path="traces/:traceId" element={<TraceDetailPage />} />
            <Route path="investigations" element={<InvestigationsListPage />} />
            <Route path="investigations/:traceId" element={<InvestigationDetailPage />} />
            <Route path="timeline" element={<TimelineExplorerPage />} />
            <Route path="timeline/:traceId" element={<TimelineExplorerPage />} />
            <Route path="replay" element={<ReplayLabPage />} />
            <Route path="replay/:traceId" element={<ReplayLabPage />} />
            <Route path="scenario-lab" element={<ScenarioLabPage />} />
            <Route path="patterns" element={<PatternIntelligencePage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="reports/:traceId" element={<ReportsPage />} />
            <Route path="integrations" element={<IntegrationsPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="demo" element={<JudgeDemoPage />} />
          </Route>

          {/* Backwards-compatible deep links */}
          <Route path="/traces" element={<Navigate to="/app/traces" replace />} />
          <Route path="/investigations" element={<Navigate to="/app/investigations" replace />} />
          <Route path="/timeline" element={<Navigate to="/app/timeline" replace />} />
          <Route path="/replay" element={<Navigate to="/app/replay" replace />} />
          <Route path="/patterns" element={<Navigate to="/app/patterns" replace />} />
          <Route path="/reports" element={<Navigate to="/app/reports" replace />} />
          <Route path="/settings" element={<Navigate to="/app/settings" replace />} />
          <Route path="*" element={<Navigate to="/app" replace />} />
        </Routes>
      </BrowserRouter>
    </TraceProvider>
  );
};

export default App;
