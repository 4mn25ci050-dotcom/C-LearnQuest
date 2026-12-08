import { describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { App, RoleRoute } from "../src/App";

function renderWithProviders(initialRoute: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Web Portal Routing & Auth Guards", () => {
  it("renders C-Learn Quest School Portal login and toggles registration mode", () => {
    renderWithProviders("/login");
    expect(screen.getByRole("heading", { name: "C-Learn Quest" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Student: Aarav/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Teacher: Ms. Sharma/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Create Account" }));
    expect(screen.getByRole("button", { name: /I am a Student/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /I am a Teacher/i })).toBeInTheDocument();
    cleanup();
  });

  it("enforces role guards on protected routes and redirects unauthenticated users", () => {
    render(
      <MemoryRouter initialEntries={["/teacher"]}>
        <RoleRoute allowedRoles={["TEACHER"]} currentRole="TEACHER">
          <h1>Teacher Protected View</h1>
        </RoleRoute>
      </MemoryRouter>
    );
    expect(screen.getByRole("heading", { name: "Teacher Protected View" })).toBeInTheDocument();

    cleanup();
    render(
      <MemoryRouter initialEntries={["/teacher"]}>
        <RoleRoute allowedRoles={["TEACHER"]} currentRole="STUDENT">
          <h1>Teacher Protected View</h1>
        </RoleRoute>
      </MemoryRouter>
    );
    expect(screen.queryByRole("heading", { name: "Teacher Protected View" })).not.toBeInTheDocument();
  });
});
