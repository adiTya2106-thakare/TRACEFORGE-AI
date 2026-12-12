import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { OverviewPage } from "./pages/OverviewPage";
import { TracesPage } from "./pages/TracesPage";
import { TraceDetailPage } from "./pages/TraceDetailPage";
import { InvestigationsPage } from "./pages/InvestigationsPage";
import { TimelineExplorerPage } from "./pages/TimelineExplorerPage";
import { ReplayLabPage } from "./pages/ReplayLabPage";
import { PatternIntelligencePage } from "./pages/PatternIntelligencePage";
import { ReportsPage } from "./pages/ReportsPage";
import { SettingsPage } from "./pages/SettingsPage";

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<OverviewPage />} />
          <Route path="traces" element={<TracesPage />} />
          <Route path="traces/:traceId" element={<TraceDetailPage />} />
          <Route path="investigations" element={<InvestigationsPage />} />
          <Route path="investigations/:traceId" element={<InvestigationsPage />} />
          <Route path="timeline" element={<TimelineExplorerPage />} />
          <Route path="timeline/:traceId" element={<TimelineExplorerPage />} />
          <Route path="replay" element={<ReplayLabPage />} />
          <Route path="replay/:traceId" element={<ReplayLabPage />} />
          <Route path="patterns" element={<PatternIntelligencePage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="reports/:traceId" element={<ReportsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
};

export default App;
