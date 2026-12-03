import React, { createContext, useContext } from "react";

export const DocumentContext = createContext({
  publicContext: false,
  pageId: null,
  blocks: [],
});
export const useDocument = () => useContext(DocumentContext);
export const DocumentProvider = ({ value, children }) => (
  <DocumentContext.Provider value={value}>{children}</DocumentContext.Provider>
);
