
import { describe, expect, it } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const wallet2 = accounts.get("wallet_2")!;
const contractName = "provider-registry";

const STATUS_PENDING = 1;
const STATUS_ACTIVE = 2;
const ERR_NOT_AUTHORIZED = 300;
const ERR_PROVIDER_ALREADY_EXISTS = 302;

describe("Provider Registry Contract", () => {
  it("should successfully register a new provider", () => {
    const { result } = simnet.callPublicFn(
      contractName,
      "register-provider",
      [
        Cl.stringAscii("Dr. Smith Clinic"),
        Cl.stringAscii("MD123456"),
        Cl.stringAscii("Cardiology"),
        Cl.uint(1),
      ],
      wallet1
    );
    expect(result).toBeOk(Cl.uint(1));
  });

  it("should allow admin to verify provider", () => {
    simnet.callPublicFn(
      contractName,
      "register-provider",
      [
        Cl.stringAscii("Dr. Johnson"),
        Cl.stringAscii("LIC789"),
        Cl.stringAscii("Pediatrics"),
        Cl.uint(2),
      ],
      wallet1
    );
    const { result } = simnet.callPublicFn(
      contractName,
      "verify-provider",
      [Cl.uint(1), Cl.stringAscii("Verified credentials")],
      deployer
    );
    expect(result).toBeOk(Cl.bool(true));
  });

  it("should check if provider is active", () => {
    simnet.callPublicFn(
      contractName,
      "register-provider",
      [
        Cl.stringAscii("Dr. Lee"),
        Cl.stringAscii("LIC999"),
        Cl.stringAscii("Surgery"),
        Cl.uint(1),
      ],
      wallet1
    );
    simnet.callPublicFn(
      contractName,
      "verify-provider",
      [Cl.uint(1), Cl.stringAscii("Verified")],
      deployer
    );
    const { result } = simnet.callReadOnlyFn(
      contractName,
      "is-provider-active",
      [Cl.uint(1)],
      wallet1
    );
    expect(result).toBeBool(true);
  });
});
