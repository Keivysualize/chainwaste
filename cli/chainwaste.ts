import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  Contract,
  encodeBytes32String,
  getAddress,
  isHexString,
  keccak256,
  type ContractTransactionReceipt,
} from "ethers";
// @ts-expect-error Untyped ESM settings module
import { actorRoles as rawActorRoles } from "../network/settings.mjs";
// @ts-expect-error Untyped ESM Besu helper module
import { openBesu, openRegistry } from "../scripts/experiments/besu.mjs";

const actorRoles = rawActorRoles as Record<string, string>;

export type ActorRole = "regulator" | "generator" | "transporter" | "processor" | "auditor" | "oracle";

export interface CliSigner {
  address: string;
}

export interface CliContext {
  mode: "besu" | "hardhat";
  rpcUrl: string;
  chainId: number;
  contractAddress: string;
  accounts: Record<string, string>;
  registry: Contract;
  sign: (role: string) => any;
  getLatestBlockNumber: () => Promise<number>;
  getLogs: (filter: {
    address: string;
    topics: (string | string[])[];
    fromBlock: number;
    toBlock: number;
  }) => Promise<any[]>;
  destroy?: () => void;
}

export const statuses = ["Created", "InTransit", "Received", "Treated"] as const;
const txOptions = { type: 0, gasPrice: 0n };

export const commands: Record<string, string[]> = {
  accounts: [],
  register: ["role", "address"],
  create: ["transporter-address", "processor-address", "waste-code", "kg", "document"],
  "pickup-weight": ["id", "kg", "seal-file"],
  pickup: ["id"],
  "received-weight": ["id", "kg"],
  receive: ["id"],
  treat: ["id", "proof-file"],
  flag: ["id", "reason-file"],
  resolve: ["id", "note-file"],
  show: ["id"],
  audit: ["id"],
  verify: ["id", "document"],
  "demo-hardhat": [],
};

const errorMessages: Record<string, string> = {
  AccessControlUnauthorizedAccount: "The account does not have the required role.",
  WrongActor: "This account is not assigned to the manifest.",
  WrongStatus: "The manifest is at the wrong stage for this action.",
  FlagStillOpen: "The auditor must resolve the flag before processing can continue.",
  FlagNotOpen: "The manifest has no open flag.",
  WeightMissing: "Record the weight with the oracle before confirming.",
  WeightAlreadyRecorded: "The weight for this stage was already recorded.",
  UnknownManifest: "The manifest ID does not exist.",
  InvalidInput: "The contract rejected an invalid input.",
};

export function formatHelp(): string {
  const lines = [
    "Usage: node cli/chainwaste.ts [--network besu|hardhat] [--as <role>] <command> [arguments]\n",
    "Commands:",
  ];
  for (const [name, args] of Object.entries(commands)) {
    lines.push("  " + [name, ...args.map((arg) => `<${arg}>`)].join(" "));
  }
  lines.push(
    "\nOptions:",
    "  --network <besu|hardhat>  Select target network (default: besu, or hardhat for demo-hardhat)",
    "  --as <role>               Override signer role (regulator|generator|transporter|processor|auditor|oracle)",
  );
  return lines.join("\n");
}

export function positive(value: string, label: string): bigint {
  if (!/^[1-9][0-9]*$/.test(value)) {
    throw new Error(`${label} must be a positive integer.`);
  }
  const parsed = BigInt(value);
  if (parsed >= 2n ** 256n) {
    throw new Error(`${label} is too large.`);
  }
  return parsed;
}

export function weight(value: string): bigint {
  const kg = positive(value, "Weight");
  if (kg > 100_000n) {
    throw new Error("Weight must be at most 100,000 kg.");
  }
  return kg;
}

export function parseAddress(value: string, label = "Address"): string {
  try {
    return getAddress(value);
  } catch {
    throw new Error(`${label} is not a valid Ethereum address: ${value}`);
  }
}

export function parseWasteCode(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error("Waste code cannot be empty.");
  }
  try {
    return encodeBytes32String(trimmed);
  } catch {
    throw new Error("Waste code must be at most 31 UTF-8 bytes.");
  }
}

export function hashFile(path: string): string {
  if (!existsSync(path)) {
    throw new Error(`Document file not found: ${path}`);
  }
  const bytes = readFileSync(path);
  if (bytes.length === 0) {
    throw new Error(`Document file cannot be empty: ${path}`);
  }
  return keccak256(bytes);
}

export function formatJson(value: unknown): string {
  return JSON.stringify(
    value,
    (_, entry) => (typeof entry === "bigint" ? entry.toString() : entry),
    2,
  );
}

export function decodeContractError(error: any, registry?: Contract): string {
  const code =
    error?.data ??
    error?.info?.error?.data ??
    error?.error?.data ??
    (typeof error?.revert?.data === "string" ? error.revert.data : undefined);

  if (registry && typeof code === "string" && isHexString(code) && code.length >= 10) {
    const decoded = registry.interface.parseError(code);
    if (decoded) {
      return `${decoded.name}: ${errorMessages[decoded.name] ?? "Contract rejected the action."}`;
    }
  }

  for (const [name, description] of Object.entries(errorMessages)) {
    if (
      error?.revert?.name === name ||
      (typeof error?.message === "string" && error.message.includes(name))
    ) {
      return `${name}: ${description}`;
    }
  }

  return error?.shortMessage ?? error?.message ?? String(error);
}

export async function createBesuContext(): Promise<CliContext> {
  const { provider, deployment } = await openBesu();
  const { registry, sign } = await openRegistry(provider, deployment);
  return {
    mode: "besu",
    rpcUrl: deployment.rpcUrl,
    chainId: Number(deployment.chainId),
    contractAddress: await registry.getAddress(),
    accounts: deployment.accounts,
    registry,
    sign,
    getLatestBlockNumber: async () => Number(await provider.send("eth_blockNumber", [])),
    getLogs: async (filter) => provider.getLogs(filter),
    destroy: () => provider.destroy(),
  };
}

export async function createHardhatContext(): Promise<CliContext> {
  const { network } = await import("hardhat");
  const connection = await network.create();
  const { ethers } = connection as any;
  const [regulator, generator, transporter, processor, auditor, oracle, otherTransporter, outsider] =
    await ethers.getSigners();
  const registry = await ethers.deployContract("ChainWasteRegistry", [regulator.address]);
  await registry.waitForDeployment();

  const signersByRole: Record<string, any> = {
    regulator,
    generator,
    transporter,
    processor,
    auditor,
    oracle,
    otherTransporter,
    outsider,
  };

  for (const [role, roleConstant] of Object.entries(actorRoles)) {
    const roleHash = await (registry as any)[roleConstant]();
    await (await (registry as any).registerActor(signersByRole[role].address, roleHash)).wait();
  }
  const transporterRoleHash = await (registry as any).TRANSPORTER_ROLE();
  await (await (registry as any).registerActor(otherTransporter.address, transporterRoleHash)).wait();

  const net = await ethers.provider.getNetwork();
  const accounts: Record<string, string> = {
    regulator: regulator.address,
    generator: generator.address,
    transporter: transporter.address,
    processor: processor.address,
    auditor: auditor.address,
    oracle: oracle.address,
    otherTransporter: otherTransporter.address,
    outsider: outsider.address,
  };

  return {
    mode: "hardhat",
    rpcUrl: "hardhat://in-process-edr",
    chainId: Number(net.chainId),
    contractAddress: await registry.getAddress(),
    accounts,
    registry: registry as unknown as Contract,
    sign: (role: string) => {
      const signer = signersByRole[role];
      if (!signer) {
        throw new Error(`Unknown actor role: ${role}`);
      }
      return signer;
    },
    getLatestBlockNumber: async () => Number(await ethers.provider.getBlockNumber()),
    getLogs: async (filter) => ethers.provider.getLogs(filter),
  };
}

export function parseCliArgs(argv: string[]): {
  networkMode: "besu" | "hardhat";
  asRole?: string;
  command?: string;
  args: string[];
} {
  let networkMode: "besu" | "hardhat" = "besu";
  let asRole: string | undefined;
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--network") {
      const value = argv[++i];
      if (value !== "besu" && value !== "hardhat") {
        throw new Error("Network must be 'besu' or 'hardhat'.");
      }
      networkMode = value;
    } else if (token === "--as") {
      const value = argv[++i];
      if (!value) {
        throw new Error("Missing role name after --as.");
      }
      asRole = value;
    } else {
      positional.push(token);
    }
  }

  const [command, ...args] = positional;
  if (command === "demo-hardhat") {
    networkMode = "hardhat";
  }
  return { networkMode, asRole, command, args };
}

export async function executeCliCommand(
  context: CliContext,
  command: string,
  args: string[],
  options: { asRole?: string; log?: (msg: string) => void } = {},
): Promise<any> {
  const log = options.log ?? console.log;
  const { registry, sign } = context;

  async function resolveRoleBadge(role: string, address: string): Promise<string> {
    const roleName = role === "regulator" ? "REGULATOR_ROLE" : (actorRoles as Record<string, string>)[role];
    if (!roleName) {
      return "unregistered";
    }
    const roleHash = await (registry as any)[roleName]();
    const active = await (registry as any).hasRole(roleHash, address);
    return active ? `${roleName} [active]` : `${roleName} [missing role]`;
  }

  async function send(defaultRole: string, method: string, ...params: unknown[]) {
    const activeRole = options.asRole ?? defaultRole;
    const signer = sign(activeRole);
    const roleStatus = await resolveRoleBadge(activeRole, signer.address);
    log(
      `Network: ${context.mode} (${context.rpcUrl}, chainId ${context.chainId}, registry ${context.contractAddress})`,
    );
    log(`Actor: ${activeRole} (${signer.address}) - ${roleStatus}`);

    const contractWithSigner = (registry.connect(signer) as any)[method];
    const tx =
      context.mode === "besu"
        ? await contractWithSigner(...params, txOptions)
        : await contractWithSigner(...params);
    log(`Submitted: ${tx.hash}`);
    const receipt: ContractTransactionReceipt = await tx.wait(1, 60_000);
    const events: Array<Record<string, unknown> & { event: string }> = receipt.logs.flatMap((entry) => {
      const parsed = registry.interface.parseLog(entry);
      if (!parsed) return [];
      const argsObj = parsed.args.toObject() as Record<string, unknown>;
      return [{ event: parsed.name, ...argsObj }];
    });
    const manifestEvent = events.find((e) => e.id !== undefined);
    const result: Record<string, unknown> = {
      txHash: tx.hash,
      block: receipt.blockNumber,
      gasUsed: receipt.gasUsed,
      ...(manifestEvent?.id !== undefined ? { manifestId: manifestEvent.id } : {}),
      events,
    };
    log(formatJson(result));
    return result;
  }

  const manifestId = () => positive(args[0], "Manifest ID");

  switch (command) {
    case "accounts": {
      log(
        `Network: ${context.mode} | RPC: ${context.rpcUrl} | Chain ID: ${context.chainId} | Registry: ${context.contractAddress}`,
      );
      const summary: Record<string, { address: string; role: string; active: boolean }> = {};
      for (const [role, address] of Object.entries(context.accounts)) {
        const roleName = role === "regulator" ? "REGULATOR_ROLE" : (actorRoles as Record<string, string>)[role];
        if (roleName) {
          const roleHash = await (registry as any)[roleName]();
          const active = Boolean(await (registry as any).hasRole(roleHash, address));
          log(`${role}: ${address} (${active ? "active" : "missing role"})`);
          summary[role] = { address, role: roleName, active };
        }
      }
      return summary;
    }

    case "register": {
      if (!Object.hasOwn(actorRoles, args[0])) {
        throw new Error("Role must be generator, transporter, processor, auditor, or oracle.");
      }
      const roleConstant = (actorRoles as Record<string, string>)[args[0]];
      const roleHash = await (registry as any)[roleConstant]();
      return send("regulator", "registerActor", parseAddress(args[1], "Actor address"), roleHash);
    }

    case "create": {
      return send(
        "generator",
        "createManifest",
        parseAddress(args[0], "Transporter address"),
        parseAddress(args[1], "Processor address"),
        parseWasteCode(args[2]),
        weight(args[3]),
        hashFile(args[4]),
      );
    }

    case "pickup-weight":
      return send("oracle", "recordPickupWeight", manifestId(), weight(args[1]), hashFile(args[2]));

    case "pickup":
      return send("transporter", "confirmPickup", manifestId());

    case "received-weight":
      return send("oracle", "recordReceivedWeight", manifestId(), weight(args[1]));

    case "receive":
      return send("processor", "confirmReceipt", manifestId());

    case "treat":
      return send("processor", "markTreated", manifestId(), hashFile(args[1]));

    case "flag":
      return send("auditor", "flagManually", manifestId(), hashFile(args[1]));

    case "resolve":
      return send("auditor", "resolveFlag", manifestId(), hashFile(args[1]));

    case "show": {
      const id = manifestId();
      const item = await (registry as any).getManifest(id);
      const result = {
        id,
        ...item.toObject(),
        status: statuses[Number(item.status)],
      };
      log(formatJson(result));
      return result;
    }

    case "verify": {
      const id = manifestId();
      const item = await (registry as any).getManifest(id);
      const actual = hashFile(args[1]);
      const matches = item.docHash === actual;
      const result = { matches, expected: item.docHash, actual };
      log(formatJson(result));
      if (!matches) {
        process.exitCode = 1;
      }
      return result;
    }

    case "audit": {
      const id = manifestId();
      await (registry as any).getManifest(id);
      const fragments = registry.interface.fragments.filter(
        (entry: any) =>
          entry.type === "event" && entry.inputs[0]?.name === "id" && entry.inputs[0].indexed,
      );
      const topics = fragments.map((event: any) => event.topicHash);
      const address = context.contractAddress;
      const latest = await context.getLatestBlockNumber();
      const manifestTopic = "0x" + id.toString(16).padStart(64, "0");
      const rows: Array<{
        event: string;
        args: Record<string, unknown>;
        actor: string;
        block: number;
        logIndex: number;
        txHash: string;
        timestamp: string;
      }> = [];

      for (let fromBlock = 0; fromBlock <= latest; fromBlock += 1_000) {
        const logs = await context.getLogs({
          address,
          topics: [topics, manifestTopic],
          fromBlock,
          toBlock: Math.min(fromBlock + 999, latest),
        });
        for (const logEntry of logs) {
          const parsed = registry.interface.parseLog(logEntry);
          if (!parsed) continue;
          const [tx, block] = await Promise.all([logEntry.getTransaction(), logEntry.getBlock()]);
          const eventObj = parsed.args.toObject();
          const actorFromEvent =
            typeof eventObj.generator === "string" ? eventObj.generator : undefined;
          rows.push({
            event: parsed.name,
            args: eventObj,
            actor: actorFromEvent ?? tx.from,
            block: logEntry.blockNumber,
            logIndex: logEntry.index,
            txHash: logEntry.transactionHash,
            timestamp: new Date(Number(block.timestamp) * 1_000).toISOString(),
          });
        }
      }

      const sorted = rows.sort((a, b) => a.block - b.block || a.logIndex - b.logIndex);
      log(formatJson(sorted));
      return sorted;
    }

    case "demo-hardhat": {
      const demoDir = fileURLToPath(new URL("./demo/", import.meta.url));
      const docOriginal = `${demoDir}manifest-asli.txt`;
      const docTampered = `${demoDir}manifest-diubah.txt`;
      const sealFile = `${demoDir}seal.txt`;
      const proofFile = `${demoDir}proof.txt`;
      const resolutionFile = `${demoDir}resolution.txt`;

      log("=== 1. Active Accounts & Roles ===");
      await executeCliCommand(context, "accounts", [], { log });

      log("\n=== 2. Normal Manifest Flow (10,000 kg -> 9,800 kg, Treated) ===");
      const created1 = await executeCliCommand(
        context,
        "create",
        [context.accounts.transporter, context.accounts.processor, "B3-DEMO", "10000", docOriginal],
        { log },
      );
      const id1 = String(created1.manifestId ?? "1");
      await executeCliCommand(context, "pickup-weight", [id1, "10000", sealFile], { log });
      await executeCliCommand(context, "pickup", [id1], { log });
      await executeCliCommand(context, "received-weight", [id1, "9800"], { log });
      await executeCliCommand(context, "receive", [id1], { log });
      await executeCliCommand(context, "treat", [id1, proofFile], { log });
      const manifest1 = await executeCliCommand(context, "show", [id1], { log });
      const audit1 = await executeCliCommand(context, "audit", [id1], { log });

      log("\n=== 3. Document Verification (Original vs Tampered) ===");
      const verifyOriginal = await executeCliCommand(context, "verify", [id1, docOriginal], { log });
      const verifyTampered = await executeCliCommand(context, "verify", [id1, docTampered], { log });
      process.exitCode = 0;

      log("\n=== 4. Weight Anomaly Flow (10,000 kg -> 1,000 kg, Blocked -> Resolved -> Treated) ===");
      const created2 = await executeCliCommand(
        context,
        "create",
        [context.accounts.transporter, context.accounts.processor, "B3-ANOMALY", "10000", docOriginal],
        { log },
      );
      const id2 = String(created2.manifestId ?? "2");
      await executeCliCommand(context, "pickup-weight", [id2, "10000", sealFile], { log });
      await executeCliCommand(context, "pickup", [id2], { log });
      await executeCliCommand(context, "received-weight", [id2, "1000"], { log });
      await executeCliCommand(context, "receive", [id2], { log });

      let blockedError = "";
      try {
        await executeCliCommand(context, "treat", [id2, proofFile], { log });
      } catch (err) {
        blockedError = decodeContractError(err, context.registry);
        log(`Expected rejection while flagged: ${blockedError}`);
      }

      await executeCliCommand(context, "resolve", [id2, resolutionFile], { log });
      await executeCliCommand(context, "treat", [id2, proofFile], { log });
      const manifest2 = await executeCliCommand(context, "show", [id2], { log });

      log("\n=== 5. Access Denial & Role Validation ===");
      let unauthorizedError = "";
      try {
        await executeCliCommand(
          context,
          "create",
          [context.accounts.transporter, context.accounts.processor, "B3-DENIED", "5000", docOriginal],
          { asRole: "transporter", log },
        );
      } catch (err) {
        unauthorizedError = decodeContractError(err, context.registry);
        log(`Expected rejection on wrong role: ${unauthorizedError}`);
      }

      return {
        manifest1,
        audit1Count: audit1.length,
        verifyOriginal,
        verifyTampered,
        blockedError,
        manifest2,
        unauthorizedError,
      };
    }

    default:
      throw new Error(`Unknown command: ${command}`);
  }
}

export async function runCli(argv = process.argv.slice(2)): Promise<void> {
  if (argv.length === 0 || argv.includes("--help") || argv.includes("-h")) {
    console.log(formatHelp());
    return;
  }

  let context: CliContext | undefined;
  try {
    const { networkMode, asRole, command, args } = parseCliArgs(argv);
    if (!command || !Object.hasOwn(commands, command) || args.length !== commands[command].length) {
      console.log(formatHelp());
      process.exitCode = 2;
      return;
    }

    context = networkMode === "hardhat" ? await createHardhatContext() : await createBesuContext();
    await executeCliCommand(context, command, args, { asRole });
  } catch (error) {
    console.error(decodeContractError(error, context?.registry));
    process.exitCode = 1;
  } finally {
    context?.destroy?.();
  }
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && (process.argv[1] === currentFile || process.argv[1].endsWith("chainwaste.mjs") || process.argv[1].endsWith("chainwaste.ts"))) {
  await runCli();
}
