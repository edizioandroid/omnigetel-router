import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyData, StoreProvider, useStore } from "./store";
import { StoreContext } from "./store-context";
import type { Session } from "./store-context";
import { testProvider } from "@/test/fixtures";

const session: Session = {
  id: "admin-1",
  username: "admin",
  name: "Administrator",
  email: "",
  role: "admin",
  active: true,
  accessMode: "all",
  combos: [],
};

const jsonResponse = (body: unknown) => ({
  ok: true,
  status: 200,
  text: async () => JSON.stringify(body),
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function Consumer() {
  const { data, session: current, update } = useStore();
  return (
    <div>
      <span data-testid="user">{current?.username ?? "none"}</span>
      <span data-testid="providers">{data.providers.length}</span>
      <button
        onClick={() =>
          update(
            (d) => ({ ...d, providers: [...d.providers, testProvider("open")] }),
            "Added provider",
          )
        }
      >
        add
      </button>
    </div>
  );
}

describe("Production state", () => {
  it("starts with zero fabricated records", () => {
    const data = emptyData();
    expect(data.providers).toEqual([]);
    expect(data.models).toEqual([]);
    expect(data.combos).toEqual([]);
    expect(data.keys).toEqual([]);
    expect(data.users).toEqual([]);
    expect(data.logs).toEqual([]);
    expect(data.audit).toEqual([]);
    expect(data.currentUserId).toBe("");
  });

  it("hydrates from the authenticated API instead of localStorage", async () => {
    const initial = emptyData();
    initial.currentUserId = session.id;
    initial.providers = [testProvider("deep")];
    initial.users = [
      {
        id: session.id,
        username: session.username,
        name: session.name,
        email: "",
        role: "admin",
        active: true,
      },
    ];
    const fetchMock = vi.fn(async () => jsonResponse({ data: initial, session }));
    vi.stubGlobal("fetch", fetchMock);

    render(
      <StoreProvider>
        <Consumer />
      </StoreProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("user").textContent).toBe("admin"));
    expect(screen.getByTestId("providers").textContent).toBe("1");
    expect(localStorage.length).toBe(0);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/state",
      expect.objectContaining({ credentials: "same-origin" }),
    );
  });

  it("persists updates to the server with an audited action", async () => {
    const initial = emptyData();
    initial.currentUserId = session.id;
    const puts: unknown[] = [];
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "PUT") {
        puts.push(JSON.parse(String(init.body)));
        return jsonResponse({ data: initial, session });
      }
      return jsonResponse({ data: initial, session });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <StoreProvider>
        <StoreContext.Consumer>
          {(value) => <span>{value ? "provider available" : "missing provider"}</span>}
        </StoreContext.Consumer>
        <Consumer />
      </StoreProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("user").textContent).toBe("admin"));
    expect(screen.getByText("provider available")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "add" }));

    await waitFor(() => expect(puts.length).toBeGreaterThanOrEqual(1));
    const payload = puts[0] as {
      data: { providers: { id: string }[]; audit: { action: string }[] };
    };
    expect(payload.data.providers.map((p) => p.id)).toEqual(["open"]);
    expect(payload.data.audit[0]?.action).toBe("Added provider");
    expect(localStorage.length).toBe(0);
  });

  it("clears the session when the API returns 401", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 401,
        text: async () => JSON.stringify({ error: "Authentication required" }),
      })),
    );
    render(
      <StoreProvider>
        <Consumer />
      </StoreProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("user").textContent).toBe("none"));
    expect(screen.getByTestId("providers").textContent).toBe("0");
  });
});
