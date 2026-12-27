import React from "react";

import { Game } from "./Game";
import { ModalProvider } from "../components/modal/ModalProvider";

export const LandExpansion: React.FC = () => (
  <ModalProvider>
    <Game />
  </ModalProvider>
);
