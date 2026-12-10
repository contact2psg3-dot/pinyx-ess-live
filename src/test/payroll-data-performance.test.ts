import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadEmployee } from "@/lib/ess/payroll-data";

const calls = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/payroll-client", () => ({ payroll: { from: calls.from, rpc: calls.rpc } }));

const employee = { id: "employee-1", client_id: "client-1", name: "Employee One" };

beforeEach(() => {
  calls.from.mockReset();
  calls.rpc.mockReset();
  calls.from.mockReturnValue({
    select: () => ({ eq: (_column: string, value: string) => ({
      single: async () => ({ data: value === employee.id ? employee : null, error: null }),
    }) }),
  });
  calls.rpc.mockResolvedValue({ data: [{ client_id: employee.client_id, name: "Client One" }], error: null });
});

describe("Employee module loading", () => {
  it("uses the validated login employee ID without repeating my_employee_id", async () => {
    const result = await loadEmployee(employee.id);

    expect(result.employee).toEqual(employee);
    expect(result.company).toEqual({ id: employee.client_id, name: "Client One" });
    expect(calls.rpc).not.toHaveBeenCalledWith("my_employee_id");
    expect(calls.rpc).toHaveBeenCalledWith("my_client_subscriptions");
  });
});
