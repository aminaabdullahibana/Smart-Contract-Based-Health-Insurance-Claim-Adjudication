
import { describe, expect, it } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const contractName = "claims-adjudication";

const DECISION_APPROVE = 1;
const DECISION_DENY = 2;
const DECISION_PARTIAL = 3;

describe("Claims Adjudication Contract", () => {
  it("should approve claim within coverage", () => {
    const { result } = simnet.callPublicFn(
      contractName,
      "adjudicate-claim",
      [
        Cl.uint(1), // claim-id
        Cl.uint(100000), // policy-coverage
        Cl.uint(5000), // policy-deductible
        Cl.uint(10000), // claim-amount
        Cl.bool(true), // is-policy-active
        Cl.bool(true), // is-provider-in-network
      ],
      deployer
    );
    expect(result).toBeOk(Cl.uint(DECISION_APPROVE));
  });

  it("should deny claim if policy inactive", () => {
    const { result } = simnet.callPublicFn(
      contractName,
      "adjudicate-claim",
      [
        Cl.uint(2),
        Cl.uint(100000),
        Cl.uint(5000),
        Cl.uint(10000),
        Cl.bool(false), // Policy inactive
        Cl.bool(true),
      ],
      deployer
    );
    expect(result).toBeOk(Cl.uint(DECISION_DENY));
  });

  it("should partial approve for out-of-network provider", () => {
    const { result } = simnet.callPublicFn(
      contractName,
      "adjudicate-claim",
      [
        Cl.uint(3),
        Cl.uint(100000),
        Cl.uint(5000),
        Cl.uint(10000),
        Cl.bool(true),
        Cl.bool(false), // Out-of-network
      ],
      deployer
    );
    expect(result).toBeOk(Cl.uint(DECISION_PARTIAL));
  });

  it("should process payment for approved claim", () => {
    simnet.callPublicFn(
      contractName,
      "adjudicate-claim",
      [
        Cl.uint(4),
        Cl.uint(100000),
        Cl.uint(5000),
        Cl.uint(10000),
        Cl.bool(true),
        Cl.bool(true),
      ],
      deployer
    );
    const { result } = simnet.callPublicFn(
      contractName,
      "process-payment",
      [Cl.uint(4), Cl.principal(wallet1)],
      deployer
    );
    expect(result).toBeOk(expect.anything());
  });
});
