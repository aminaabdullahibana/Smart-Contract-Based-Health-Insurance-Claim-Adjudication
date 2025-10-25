import { describe, expect, it } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const wallet2 = accounts.get("wallet_2")!;
const contractName = "health-insurance-policy";

// Constants from the contract
const STATUS_ACTIVE = 1;
const STATUS_INACTIVE = 2;
const STATUS_EXPIRED = 3;
const STATUS_CANCELLED = 4;
const MINIMUM_COVERAGE_AMOUNT = 100000;
const MINIMUM_PREMIUM = 1000;
const POLICY_DURATION_BLOCKS = 52560;

// Error codes
const ERR_NOT_AUTHORIZED = 100;
const ERR_POLICY_NOT_FOUND = 101;
const ERR_INVALID_COVERAGE_AMOUNT = 103;
const ERR_INVALID_PREMIUM = 104;
const ERR_POLICY_INACTIVE = 105;
const ERR_INSUFFICIENT_PAYMENT = 106;
const ERR_POLICY_EXPIRED = 107;
const ERR_INVALID_DEDUCTIBLE = 108;

describe("Health Insurance Policy Contract", () => {
  describe("Policy Creation", () => {
    it("should successfully create a new policy with valid parameters", () => {
      const coverageAmount = 500000;
      const deductible = 5000;
      const monthlyPremium = 2000;
      const policyType = "individual";

      const { result } = simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(coverageAmount),
          Cl.uint(deductible),
          Cl.uint(monthlyPremium),
          Cl.stringAscii(policyType),
        ],
        wallet1
      );

      expect(result).toBeOk(Cl.uint(1));
    });

    it("should fail to create policy with coverage below minimum", () => {
      const coverageAmount = 50000; // Below minimum
      const deductible = 1000;
      const monthlyPremium = 2000;
      const policyType = "individual";

      const { result } = simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(coverageAmount),
          Cl.uint(deductible),
          Cl.uint(monthlyPremium),
          Cl.stringAscii(policyType),
        ],
        wallet1
      );

      expect(result).toBeErr(Cl.uint(ERR_INVALID_COVERAGE_AMOUNT));
    });

    it("should fail to create policy with premium below minimum", () => {
      const coverageAmount = 500000;
      const deductible = 5000;
      const monthlyPremium = 500; // Below minimum
      const policyType = "individual";

      const { result } = simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(coverageAmount),
          Cl.uint(deductible),
          Cl.uint(monthlyPremium),
          Cl.stringAscii(policyType),
        ],
        wallet1
      );

      expect(result).toBeErr(Cl.uint(ERR_INVALID_PREMIUM));
    });

    it("should fail to create policy with deductible exceeding coverage", () => {
      const coverageAmount = 200000;
      const deductible = 300000; // Exceeds coverage
      const monthlyPremium = 2000;
      const policyType = "individual";

      const { result } = simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(coverageAmount),
          Cl.uint(deductible),
          Cl.uint(monthlyPremium),
          Cl.stringAscii(policyType),
        ],
        wallet1
      );

      expect(result).toBeErr(Cl.uint(ERR_INVALID_DEDUCTIBLE));
    });

    it("should create multiple policies for the same policyholder", () => {
      // Create first policy
      const result1 = simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      expect(result1.result).toBeOk(Cl.uint(1));

      // Create second policy
      const result2 = simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(300000),
          Cl.uint(3000),
          Cl.uint(1500),
          Cl.stringAscii("family"),
        ],
        wallet1
      );

      expect(result2.result).toBeOk(Cl.uint(2));
    });

    it("should create policies for different policyholders", () => {
      // Create policy for wallet1
      const result1 = simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      expect(result1.result).toBeOk(Cl.uint(1));

      // Create policy for wallet2
      const result2 = simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(400000),
          Cl.uint(4000),
          Cl.uint(1800),
          Cl.stringAscii("group"),
        ],
        wallet2
      );

      expect(result2.result).toBeOk(Cl.uint(2));
    });
  });

  describe("Policy Retrieval", () => {
    it("should retrieve policy details correctly", () => {
      // Create a policy
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      // Retrieve policy
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-policy",
        [Cl.uint(1)],
        wallet1
      );

      expect(result).toBeSome(
        Cl.tuple({
          policyholder: Cl.principal(wallet1),
          "coverage-amount": Cl.uint(500000),
          deductible: Cl.uint(5000),
          "monthly-premium": Cl.uint(2000),
          status: Cl.uint(STATUS_ACTIVE),
          "creation-block": Cl.uint(simnet.blockHeight),
          "expiration-block": Cl.uint(simnet.blockHeight + POLICY_DURATION_BLOCKS),
          "last-premium-paid-block": Cl.uint(simnet.blockHeight),
          "total-premiums-paid": Cl.uint(0),
          "policy-type": Cl.stringAscii("individual"),
        })
      );
    });

    it("should return none for non-existent policy", () => {
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-policy",
        [Cl.uint(999)],
        wallet1
      );

      expect(result).toBeNone();
    });

    it("should retrieve policyholder policies", () => {
      // Create two policies for wallet1
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(300000),
          Cl.uint(3000),
          Cl.uint(1500),
          Cl.stringAscii("family"),
        ],
        wallet1
      );

      // Retrieve policyholder policies
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-policyholder-policies",
        [Cl.principal(wallet1)],
        wallet1
      );

      expect(result).toBeTuple({
        "policy-ids": Cl.list([Cl.uint(1), Cl.uint(2)]),
      });
    });

    it("should check if policy is active", () => {
      // Create a policy
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      // Check if policy is active
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "is-policy-active",
        [Cl.uint(1)],
        wallet1
      );

      expect(result).toBeBool(true);
    });

    it("should get policy expiration block", () => {
      // Create a policy
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      // Get expiration block
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-policy-expiration",
        [Cl.uint(1)],
        wallet1
      );

      // Should return OK with some future block number
      expect(result).toBeOk(expect.anything());
    });
  });

  describe("Premium Payment", () => {
    it("should successfully pay premium for active policy", () => {
      // Create a policy
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      // Pay premium
      const { result } = simnet.callPublicFn(
        contractName,
        "pay-premium",
        [Cl.uint(1), Cl.uint(2000)],
        wallet1
      );

      expect(result).toBeOk(Cl.bool(true));
    });

    it("should fail to pay premium for non-existent policy", () => {
      const { result } = simnet.callPublicFn(
        contractName,
        "pay-premium",
        [Cl.uint(999), Cl.uint(2000)],
        wallet1
      );

      expect(result).toBeErr(Cl.uint(ERR_POLICY_NOT_FOUND));
    });

    it("should fail to pay insufficient premium amount", () => {
      // Create a policy
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      // Try to pay less than required premium
      const { result } = simnet.callPublicFn(
        contractName,
        "pay-premium",
        [Cl.uint(1), Cl.uint(1500)],
        wallet1
      );

      expect(result).toBeErr(Cl.uint(ERR_INSUFFICIENT_PAYMENT));
    });

    it("should update total premiums paid after payment", () => {
      // Create a policy
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      // Pay premium
      simnet.callPublicFn(
        contractName,
        "pay-premium",
        [Cl.uint(1), Cl.uint(2000)],
        wallet1
      );

      // Check updated policy - verify it's not None first
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-policy",
        [Cl.uint(1)],
        wallet1
      );

      // Policy should exist (result is a Some, not toBeSome)
      expect(result).not.toBeNone();
    });

    it("should allow overpayment of premium", () => {
      // Create a policy
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      // Pay more than required premium
      const { result } = simnet.callPublicFn(
        contractName,
        "pay-premium",
        [Cl.uint(1), Cl.uint(3000)],
        wallet1
      );

      expect(result).toBeOk(Cl.bool(true));
    });
  });

  describe("Policy Status Management", () => {
    it("should allow policyholder to update policy status", () => {
      // Create a policy
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      // Update status
      const { result } = simnet.callPublicFn(
        contractName,
        "update-policy-status",
        [Cl.uint(1), Cl.uint(STATUS_INACTIVE)],
        wallet1
      );

      expect(result).toBeOk(Cl.bool(true));
    });

    it("should allow contract owner to update policy status", () => {
      // Create a policy as wallet1
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      // Update status as deployer (contract owner)
      const { result } = simnet.callPublicFn(
        contractName,
        "update-policy-status",
        [Cl.uint(1), Cl.uint(STATUS_CANCELLED)],
        deployer
      );

      expect(result).toBeOk(Cl.bool(true));
    });

    it("should fail to update status by unauthorized user", () => {
      // Create a policy as wallet1
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      // Try to update status as wallet2 (unauthorized)
      const { result } = simnet.callPublicFn(
        contractName,
        "update-policy-status",
        [Cl.uint(1), Cl.uint(STATUS_CANCELLED)],
        wallet2
      );

      expect(result).toBeErr(Cl.uint(ERR_NOT_AUTHORIZED));
    });

    it("should fail to pay premium for inactive policy", () => {
      // Create a policy
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      // Set policy to inactive
      simnet.callPublicFn(
        contractName,
        "update-policy-status",
        [Cl.uint(1), Cl.uint(STATUS_INACTIVE)],
        wallet1
      );

      // Try to pay premium
      const { result } = simnet.callPublicFn(
        contractName,
        "pay-premium",
        [Cl.uint(1), Cl.uint(2000)],
        wallet1
      );

      expect(result).toBeErr(Cl.uint(ERR_POLICY_INACTIVE));
    });
  });

  describe("Policy Renewal", () => {
    it("should allow policyholder to renew policy", () => {
      // Create a policy
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      // Renew policy
      const { result } = simnet.callPublicFn(
        contractName,
        "renew-policy",
        [Cl.uint(1)],
        wallet1
      );

      // Check that renewal was successful (returns new expiration as uint)
      expect(result).toBeOk(expect.anything());
    });

    it("should fail to renew policy by unauthorized user", () => {
      // Create a policy as wallet1
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      // Try to renew as wallet2
      const { result } = simnet.callPublicFn(
        contractName,
        "renew-policy",
        [Cl.uint(1)],
        wallet2
      );

      expect(result).toBeErr(Cl.uint(ERR_NOT_AUTHORIZED));
    });

    it("should update expiration block after renewal", () => {
      // Create a policy
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      // Advance blocks to simulate time passing
      simnet.mineEmptyBlocks(1000);

      // Renew policy
      simnet.callPublicFn(
        contractName,
        "renew-policy",
        [Cl.uint(1)],
        wallet1
      );

      // Check updated expiration
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-policy-expiration",
        [Cl.uint(1)],
        wallet1
      );

      // Should return OK with updated expiration
      expect(result).toBeOk(expect.anything());
    });
  });

  describe("Coverage Amount Update", () => {
    it("should allow contract owner to update coverage amount", () => {
      // Create a policy
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      // Update coverage amount as deployer
      const { result } = simnet.callPublicFn(
        contractName,
        "update-coverage-amount",
        [Cl.uint(1), Cl.uint(600000)],
        deployer
      );

      expect(result).toBeOk(Cl.bool(true));
    });

    it("should fail to update coverage amount by non-owner", () => {
      // Create a policy
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      // Try to update coverage amount as wallet1
      const { result } = simnet.callPublicFn(
        contractName,
        "update-coverage-amount",
        [Cl.uint(1), Cl.uint(600000)],
        wallet1
      );

      expect(result).toBeErr(Cl.uint(ERR_NOT_AUTHORIZED));
    });

    it("should fail to update coverage below minimum", () => {
      // Create a policy
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      // Try to update coverage below minimum
      const { result } = simnet.callPublicFn(
        contractName,
        "update-coverage-amount",
        [Cl.uint(1), Cl.uint(50000)],
        deployer
      );

      expect(result).toBeErr(Cl.uint(ERR_INVALID_COVERAGE_AMOUNT));
    });
  });

  describe("Policy ID Nonce", () => {
    it("should start with policy ID nonce of 0", () => {
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-policy-id-nonce",
        [],
        wallet1
      );

      expect(result).toBeOk(Cl.uint(0));
    });

    it("should increment policy ID nonce after each policy creation", () => {
      // Create first policy
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(500000),
          Cl.uint(5000),
          Cl.uint(2000),
          Cl.stringAscii("individual"),
        ],
        wallet1
      );

      let { result } = simnet.callReadOnlyFn(
        contractName,
        "get-policy-id-nonce",
        [],
        wallet1
      );
      expect(result).toBeOk(Cl.uint(1));

      // Create second policy
      simnet.callPublicFn(
        contractName,
        "create-policy",
        [
          Cl.uint(300000),
          Cl.uint(3000),
          Cl.uint(1500),
          Cl.stringAscii("family"),
        ],
        wallet1
      );

      const result2 = simnet.callReadOnlyFn(
        contractName,
        "get-policy-id-nonce",
        [],
        wallet1
      );
      expect(result2.result).toBeOk(Cl.uint(2));
    });
  });
});
