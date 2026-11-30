import { expect } from "chai";
import { fileURLToPath } from "node:url";
import {
  createHardhatContext,
  decodeContractError,
  executeCliCommand,
  hashFile,
  parseAddress,
  parseWasteCode,
  positive,
  weight,
} from "../cli/chainwaste.js";

const demoDir = fileURLToPath(new URL("../cli/demo/", import.meta.url));
const docOriginal = `${demoDir}manifest-asli.txt`;
const docTampered = `${demoDir}manifest-diubah.txt`;
const sealFile = `${demoDir}seal.txt`;
const proofFile = `${demoDir}proof.txt`;
const reasonFile = `${demoDir}reason.txt`;
const resolutionFile = `${demoDir}resolution.txt`;

describe("ChainWaste CLI (TypeScript & ethers.js integration)", function () {
  it("validates CLI inputs before sending transactions", function () {
    expect(() => positive("0", "Manifest ID")).to.throw("Manifest ID must be a positive integer.");
    expect(() => positive("-5", "Manifest ID")).to.throw("Manifest ID must be a positive integer.");
    expect(() => weight("100001")).to.throw("Weight must be at most 100,000 kg.");
    expect(() => parseAddress("0x1234", "Transporter address")).to.throw(
      "Transporter address is not a valid Ethereum address",
    );
    expect(() => parseWasteCode("   ")).to.throw("Waste code cannot be empty.");
    expect(() => hashFile(`${demoDir}non-existent.txt`)).to.throw("Document file not found");
  });

  it("lists active accounts and allows Regulator to register a new actor via CLI", async function () {
    const context = await createHardhatContext();
    const logs: string[] = [];
    const log = (msg: string) => logs.push(msg);

    const accounts = await executeCliCommand(context, "accounts", [], { log });
    expect(accounts.regulator.active).to.equal(true);
    expect(accounts.generator.active).to.equal(true);
    expect(accounts.transporter.active).to.equal(true);
    expect(accounts.processor.active).to.equal(true);
    expect(accounts.auditor.active).to.equal(true);
    expect(accounts.oracle.active).to.equal(true);

    const regResult = await executeCliCommand(
      context,
      "register",
      ["generator", context.accounts.outsider],
      { log },
    );
    expect(regResult.txHash).to.match(/^0x[0-9a-fA-F]{64}$/);
  });

  it("executes the normal manifest lifecycle to Treated, verifies documents, and builds the audit trail", async function () {
    const context = await createHardhatContext();
    const log = () => {};

    const createTx = await executeCliCommand(
      context,
      "create",
      [context.accounts.transporter, context.accounts.processor, "B3-DEMO", "10000", docOriginal],
      { log },
    );
    expect(createTx.manifestId).to.equal(1n);
    expect(createTx.txHash).to.match(/^0x[0-9a-fA-F]{64}$/);

    await executeCliCommand(context, "pickup-weight", ["1", "10000", sealFile], { log });
    await executeCliCommand(context, "pickup", ["1"], { log });
    await executeCliCommand(context, "received-weight", ["1", "9800"], { log });
    await executeCliCommand(context, "receive", ["1"], { log });
    await executeCliCommand(context, "treat", ["1", proofFile], { log });

    const shown = await executeCliCommand(context, "show", ["1"], { log });
    expect(shown.status).to.equal("Treated");
    expect(shown.flagged).to.equal(false);
    expect(shown.declaredWeightKg).to.equal(10_000n);
    expect(shown.pickupWeightKg).to.equal(10_000n);
    expect(shown.receivedWeightKg).to.equal(9_800n);

    const verifyOk = await executeCliCommand(context, "verify", ["1", docOriginal], { log });
    expect(verifyOk.matches).to.equal(true);
    expect(verifyOk.expected).to.equal(hashFile(docOriginal));

    const verifyBad = await executeCliCommand(context, "verify", ["1", docTampered], { log });
    expect(verifyBad.matches).to.equal(false);
    expect(verifyBad.actual).to.equal(hashFile(docTampered));
    process.exitCode = 0;

    const trail = await executeCliCommand(context, "audit", ["1"], { log });
    expect(trail.map((item: any) => item.event)).to.deep.equal([
      "ManifestCreated",
      "WeightRecorded",
      "StatusChanged",
      "WeightRecorded",
      "StatusChanged",
      "StatusChanged",
      "TreatmentRecorded",
    ]);
    expect(trail[0].actor).to.equal(context.accounts.generator);
    expect(trail[1].actor).to.equal(context.accounts.oracle);
    expect(trail[2].actor).to.equal(context.accounts.transporter);
    expect(trail[4].actor).to.equal(context.accounts.processor);
  });

  it("handles weight anomaly (10,000 kg -> 1,000 kg), blocks treatment, and allows auditor resolution", async function () {
    const context = await createHardhatContext();
    const log = () => {};

    await executeCliCommand(
      context,
      "create",
      [context.accounts.transporter, context.accounts.processor, "B3-ANOMALY", "10000", docOriginal],
      { log },
    );
    await executeCliCommand(context, "pickup-weight", ["1", "10000", sealFile], { log });
    await executeCliCommand(context, "pickup", ["1"], { log });
    await executeCliCommand(context, "received-weight", ["1", "1000"], { log });
    const receiptTx = await executeCliCommand(context, "receive", ["1"], { log });

    const eventNames = receiptTx.events.map((e: any) => e.event);
    expect(eventNames).to.include("AnomalyDetected");

    let flagError = "";
    try {
      await executeCliCommand(context, "treat", ["1", proofFile], { log });
    } catch (error) {
      flagError = decodeContractError(error, context.registry);
    }
    expect(flagError).to.equal(
      "FlagStillOpen: The auditor must resolve the flag before processing can continue.",
    );

    await executeCliCommand(context, "resolve", ["1", resolutionFile], { log });
    await executeCliCommand(context, "treat", ["1", proofFile], { log });

    const finalState = await executeCliCommand(context, "show", ["1"], { log });
    expect(finalState.status).to.equal("Treated");
    expect(finalState.flagged).to.equal(false);
  });

  it("reports clear messages for wrong role, wrong assigned actor, wrong status, and manual audit flag", async function () {
    const context = await createHardhatContext();
    const log = () => {};

    let wrongRoleMsg = "";
    try {
      await executeCliCommand(
        context,
        "create",
        [context.accounts.transporter, context.accounts.processor, "B3-ERR", "10000", docOriginal],
        { asRole: "transporter", log },
      );
    } catch (error) {
      wrongRoleMsg = decodeContractError(error, context.registry);
    }
    expect(wrongRoleMsg).to.equal(
      "AccessControlUnauthorizedAccount: The account does not have the required role.",
    );

    await executeCliCommand(
      context,
      "create",
      [context.accounts.transporter, context.accounts.processor, "B3-ERR", "10000", docOriginal],
      { log },
    );

    let wrongStatusMsg = "";
    try {
      await executeCliCommand(context, "receive", ["1"], { log });
    } catch (error) {
      wrongStatusMsg = decodeContractError(error, context.registry);
    }
    expect(wrongStatusMsg).to.equal("WrongStatus: The manifest is at the wrong stage for this action.");

    await executeCliCommand(context, "pickup-weight", ["1", "10000", sealFile], { log });

    let wrongActorMsg = "";
    try {
      await executeCliCommand(context, "pickup", ["1"], { asRole: "otherTransporter", log });
    } catch (error) {
      wrongActorMsg = decodeContractError(error, context.registry);
    }
    expect(wrongActorMsg).to.equal("WrongActor: This account is not assigned to the manifest.");

    await executeCliCommand(context, "flag", ["1", reasonFile], { log });
    const flaggedManifest = await executeCliCommand(context, "show", ["1"], { log });
    expect(flaggedManifest.flagged).to.equal(true);
  });
});
