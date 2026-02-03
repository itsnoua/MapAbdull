// src/App.jsx
import { BrowserRouter, Routes, Route } from "react-router-dom";
import HomePage from "./pages/HomePage";
import MunicipalityPage from "./pages/MunicipalityPage";
import AbhaPage from "./pages/AbhaPage";
import "./App.css";
import "leaflet/dist/leaflet.css";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/abha" element={<AbhaPage />} />
        <Route path="/municipality/:name" element={<MunicipalityPage />} />
      </Routes>
    </BrowserRouter>
  );
}
