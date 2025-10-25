
import { describe, expect, it } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const wallet2 = accounts.get("wallet_2")!;
const contractName = "claims-management";

// Constants
const STATUS_SUBMITTED = 1;
const STATUS_UNDER_REVIEW = 2;
const STATUS_APPROVED = 3;
const STATUS_DENIED = 4;
const STATUS_PAID = 5;
const STATUS_APPEALED = 6;
const MINIMUM_CLAIM_AMOUNT = 1000;

// Error codes
const ERR_NOT_AUTHORIZED = 200;
const ERR_CLAIM_NOT_FOUND = 201;
const ERR_INVALID_CLAIM_AMOUNT = 202;
const ERR_CLAIM_ALREADY_PROCESSED = 204;
const ERR_INVALID_STATUS = 205;
const ERR_DOCUMENTATION_REQUIRED = 207;

describe("Claims Management Contract", () => {
  describe("Claim Submission", () => {
    it("should successfully submit a new claim with valid parameters", () => {
      const { result } = simnet.callPublicFn(
        contractName,
        "submit-claim",
        [
          Cl.uint(1), // policy-id
          Cl.uint(1), // provider-id
          Cl.uint(50000), // claim-amount
          Cl.stringAscii("ICD10-A01"), // diagnosis-code
          Cl.uint(100), // treatment-date
          Cl.stringAscii("QmHash123456789"), // documentation-hash
          Cl.stringAscii("Routine checkup"), // notes
        ],
        wallet1
      );

      expect(result).toBeOk(Cl.uint(1));
    });

    it("should fail to submit claim with amount below minimum", () => {
      const { result } = simnet.callPublicFn(
        contractName,
        "submit-claim",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.uint(500), // Below minimum
          Cl.stringAscii("ICD10-A01"),
          Cl.uint(100),
          Cl.stringAscii("QmHash123456789"),
          Cl.stringAscii("Test"),
        ],
        wallet1
      );

      expect(result).toBeErr(Cl.uint(ERR_INVALID_CLAIM_AMOUNT));
    });

    it("should fail to submit claim without documentation", () => {
      const { result } = simnet.callPublicFn(
        contractName,
        "submit-claim",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.uint(50000),
          Cl.stringAscii("ICD10-A01"),
          Cl.uint(100),
          Cl.stringAscii(""), // Empty documentation
          Cl.stringAscii("Test"),
        ],
        wallet1
      );

      expect(result).toBeErr(Cl.uint(ERR_DOCUMENTATION_REQUIRED));
    });

    it("should create multiple claims for same claimant", () => {
      const result1 = simnet.callPublicFn(
        contractName,
        "submit-claim",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.uint(50000),
          Cl.stringAscii("ICD10-A01"),
          Cl.uint(100),
          Cl.stringAscii("QmHash1"),
          Cl.stringAscii("First claim"),
        ],
        wallet1
      );

      const result2 = simnet.callPublicFn(
        contractName,
        "submit-claim",
        [
          Cl.uint(1),
          Cl.uint(2),
          Cl.uint(30000),
          Cl.stringAscii("ICD10-B02"),
          Cl.uint(200),
          Cl.stringAscii("QmHash2"),
          Cl.stringAscii("Second claim"),
        ],
        wallet1
      );

      expect(result1.result).toBeOk(Cl.uint(1));
      expect(result2.result).toBeOk(Cl.uint(2));
    });
  });

  describe("Claim Retrieval", () => {
    it("should retrieve claim details correctly", () => {
      // Submit a claim
      simnet.callPublicFn(
        contractName,
        "submit-claim",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.uint(50000),
          Cl.stringAscii("ICD10-A01"),
          Cl.uint(100),
          Cl.stringAscii("QmHash123456789"),
          Cl.stringAscii("Routine checkup"),
        ],
        wallet1
      );

      // Retrieve claim
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-claim",
        [Cl.uint(1)],
        wallet1
      );

      expect(result).not.toBeNone();
    });

    it("should return none for non-existent claim", () => {
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-claim",
        [Cl.uint(999)],
        wallet1
      );

      expect(result).toBeNone();
    });

    it("should retrieve claimant claims list", () => {
      // Submit two claims
      simnet.callPublicFn(
        contractName,
        "submit-claim",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.uint(50000),
          Cl.stringAscii("ICD10-A01"),
          Cl.uint(100),
          Cl.stringAscii("QmHash1"),
          Cl.stringAscii("First"),
        ],
        wallet1
      );

      simnet.callPublicFn(
        contractName,
        "submit-claim",
        [
          Cl.uint(2),
          Cl.uint(2),
          Cl.uint(30000),
          Cl.stringAscii("ICD10-B02"),
          Cl.uint(200),
          Cl.stringAscii("QmHash2"),
          Cl.stringAscii("Second"),
        ],
        wallet1
      );

      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-claimant-claims",
        [Cl.principal(wallet1)],
        wallet1
      );

      expect(result).toBeTuple({
        "claim-ids": Cl.list([Cl.uint(1), Cl.uint(2)]),
      });
    });

    it("should check if claim is in final state", () => {
      // Submit claim
      simnet.callPublicFn(
        contractName,
        "submit-claim",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.uint(50000),
          Cl.stringAscii("ICD10-A01"),
          Cl.uint(100),
          Cl.stringAscii("QmHash123"),
          Cl.stringAscii("Test"),
        ],
        wallet1
      );

      // Check if final (should be false for submitted claim)
      let { result } = simnet.callReadOnlyFn(
        contractName,
        "is-claim-final",
        [Cl.uint(1)],
        wallet1
      );
      expect(result).toBeBool(false);
    });
  });

  describe("Claim Status Updates", () => {
    it("should allow claimant to update claim status", () => {
      // Submit claim
      simnet.callPublicFn(
        contractName,
        "submit-claim",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.uint(50000),
          Cl.stringAscii("ICD10-A01"),
          Cl.uint(100),
          Cl.stringAscii("QmHash123"),
          Cl.stringAscii("Test"),
        ],
        wallet1
      );

      // Update status
      const { result } = simnet.callPublicFn(
        contractName,
        "update-claim-status",
        [
          Cl.uint(1),
          Cl.uint(STATUS_UNDER_REVIEW),
          Cl.stringAscii("Under review by adjuster"),
        ],
        wallet1
      );

      expect(result).toBeOk(Cl.bool(true));
    });

    it("should allow contract owner to update claim status", () => {
      // Submit claim as wallet1
      simnet.callPublicFn(
        contractName,
        "submit-claim",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.uint(50000),
          Cl.stringAscii("ICD10-A01"),
          Cl.uint(100),
          Cl.stringAscii("QmHash123"),
          Cl.stringAscii("Test"),
        ],
        wallet1
      );

      // Update as deployer
      const { result } = simnet.callPublicFn(
        contractName,
        "update-claim-status",
        [
          Cl.uint(1),
          Cl.uint(STATUS_APPROVED),
          Cl.stringAscii("Claim approved"),
        ],
        deployer
      );

      expect(result).toBeOk(Cl.bool(true));
    });

    it("should fail to update status by unauthorized user", () => {
      // Submit claim as wallet1
      simnet.callPublicFn(
        contractName,
        "submit-claim",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.uint(50000),
          Cl.stringAscii("ICD10-A01"),
          Cl.uint(100),
          Cl.stringAscii("QmHash123"),
          Cl.stringAscii("Test"),
        ],
        wallet1
      );

      // Try to update as wallet2
      const { result } = simnet.callPublicFn(
        contractName,
        "update-claim-status",
        [
          Cl.uint(1),
          Cl.uint(STATUS_APPROVED),
          Cl.stringAscii("Trying to approve"),
        ],
        wallet2
      );

      expect(result).toBeErr(Cl.uint(ERR_NOT_AUTHORIZED));
    });

    it("should fail to update status of finalized claim", () => {
      // Submit claim
      simnet.callPublicFn(
        contractName,
        "submit-claim",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.uint(50000),
          Cl.stringAscii("ICD10-A01"),
          Cl.uint(100),
          Cl.stringAscii("QmHash123"),
          Cl.stringAscii("Test"),
        ],
        wallet1
      );

      // Mark as paid (final status)
      simnet.callPublicFn(
        contractName,
        "update-claim-status",
        [Cl.uint(1), Cl.uint(STATUS_PAID), Cl.stringAscii("Paid")],
        wallet1
      );

      // Try to update again
      const { result } = simnet.callPublicFn(
        contractName,
        "update-claim-status",
        [
          Cl.uint(1),
          Cl.uint(STATUS_UNDER_REVIEW),
          Cl.stringAscii("Trying to change"),
        ],
        wallet1
      );

      expect(result).toBeErr(Cl.uint(ERR_CLAIM_ALREADY_PROCESSED));
    });
  });

  describe("Claim Documentation", () => {
    it("should allow claimant to update documentation", () => {
      // Submit claim
      simnet.callPublicFn(
        contractName,
        "submit-claim",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.uint(50000),
          Cl.stringAscii("ICD10-A01"),
          Cl.uint(100),
          Cl.stringAscii("QmHash123"),
          Cl.stringAscii("Test"),
        ],
        wallet1
      );

      // Update documentation
      const { result } = simnet.callPublicFn(
        contractName,
        "update-claim-documentation",
        [Cl.uint(1), Cl.stringAscii("QmNewHash456")],
        wallet1
      );

      expect(result).toBeOk(Cl.bool(true));
    });

    it("should fail to update documentation by non-claimant", () => {
      // Submit claim as wallet1
      simnet.callPublicFn(
        contractName,
        "submit-claim",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.uint(50000),
          Cl.stringAscii("ICD10-A01"),
          Cl.uint(100),
          Cl.stringAscii("QmHash123"),
          Cl.stringAscii("Test"),
        ],
        wallet1
      );

      // Try to update as wallet2
      const { result } = simnet.callPublicFn(
        contractName,
        "update-claim-documentation",
        [Cl.uint(1), Cl.stringAscii("QmNewHash456")],
        wallet2
      );

      expect(result).toBeErr(Cl.uint(ERR_NOT_AUTHORIZED));
    });
  });

  describe("Claim Notes", () => {
    it("should allow claimant to add notes", () => {
      // Submit claim
      simnet.callPublicFn(
        contractName,
        "submit-claim",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.uint(50000),
          Cl.stringAscii("ICD10-A01"),
          Cl.uint(100),
          Cl.stringAscii("QmHash123"),
          Cl.stringAscii("Initial notes"),
        ],
        wallet1
      );

      // Add notes
      const { result } = simnet.callPublicFn(
        contractName,
        "add-claim-notes",
        [Cl.uint(1), Cl.stringAscii("Updated notes with more details")],
        wallet1
      );

      expect(result).toBeOk(Cl.bool(true));
    });

    it("should allow contract owner to add notes", () => {
      // Submit claim as wallet1
      simnet.callPublicFn(
        contractName,
        "submit-claim",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.uint(50000),
          Cl.stringAscii("ICD10-A01"),
          Cl.uint(100),
          Cl.stringAscii("QmHash123"),
          Cl.stringAscii("Initial"),
        ],
        wallet1
      );

      // Add notes as deployer
      const { result } = simnet.callPublicFn(
        contractName,
        "add-claim-notes",
        [Cl.uint(1), Cl.stringAscii("Adjuster notes")],
        deployer
      );

      expect(result).toBeOk(Cl.bool(true));
    });
  });

  describe("Claim Appeals", () => {
    it("should allow claimant to appeal denied claim", () => {
      // Submit claim
      simnet.callPublicFn(
        contractName,
        "submit-claim",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.uint(50000),
          Cl.stringAscii("ICD10-A01"),
          Cl.uint(100),
          Cl.stringAscii("QmHash123"),
          Cl.stringAscii("Test"),
        ],
        wallet1
      );

      // Deny claim
      simnet.callPublicFn(
        contractName,
        "update-claim-status",
        [Cl.uint(1), Cl.uint(STATUS_DENIED), Cl.stringAscii("Denied")],
        deployer
      );

      // Appeal
      const { result } = simnet.callPublicFn(
        contractName,
        "appeal-claim",
        [Cl.uint(1), Cl.stringAscii("I believe this should be covered")],
        wallet1
      );

      expect(result).toBeOk(Cl.bool(true));
    });

    it("should fail to appeal non-denied claim", () => {
      // Submit claim (status: submitted)
      simnet.callPublicFn(
        contractName,
        "submit-claim",
        [
          Cl.uint(1),
          Cl.uint(1),
          Cl.uint(50000),
          Cl.stringAscii("ICD10-A01"),
          Cl.uint(100),
          Cl.stringAscii("QmHash123"),
          Cl.stringAscii("Test"),
        ],
        wallet1
      );

      // Try to appeal without denial
      const { result } = simnet.callPublicFn(
        contractName,
        "appeal-claim",
        [Cl.uint(1), Cl.stringAscii("Appeal reason")],
        wallet1
      );

      expect(result).toBeErr(Cl.uint(ERR_INVALID_STATUS));
    });
  });
});
