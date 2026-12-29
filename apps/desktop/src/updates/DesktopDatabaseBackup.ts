import * as NodeSqlite from "node:sqlite";

import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";

import * as DesktopEnvironment from "../app/DesktopEnvironment.ts";

const DATABASE_FILE = "statev2.sqlite";
/** Next to `userdata` in the T3 home. Old copies in it are deleted. */
export const DATABASE_BACKUP_DIRECTORY = "update-backups";
const BACKUP_SUFFIX = ".sqlite";
const PARTIAL_SUFFIX = ".partial";
const KEPT_BACKUPS = 2;
// About 40 MB per step; the default of 100 pages makes a large database take thousands of steps.
const BACKUP_PAGES_PER_STEP = 10_000;
const BACKUP_LOCK_TIMEOUT_MS = 5_000;

export class DesktopDatabaseBackupError extends Schema.TaggedError<DesktopDatabaseBackupError>()(
  "DesktopDatabaseBackupError",
  { cause: Schema.Defect() },
) {
  override get message(): string {
    return "Could not back up the database, so the update was not installed.";
  }
}

export class DesktopDatabaseBackup extends Context.Service<
  DesktopDatabaseBackup,
  {
    /** Copies the Windows, macOS or Linux backend's database. A WSL backend's is not included. */
    readonly backUp: Effect.Effect<void, DesktopDatabaseBackupError>;
  }
>()("@t3tools/desktop/updates/DesktopDatabaseBackup") {}

const copyDatabase = async (source: string, destination: string) => {
  const database = new NodeSqlite.DatabaseSync(source, {
    readOnly: true,
    timeout: BACKUP_LOCK_TIMEOUT_MS,
  });
  try {
    await NodeSqlite.backup(database, destination, { rate: BACKUP_PAGES_PER_STEP });
  } finally {
    database.close();
  }
};

const make = Effect.gen(function* () {
  const { path, stateDir, baseDir, appVersion } = yield* DesktopEnvironment.DesktopEnvironment;
  const fileSystem = yield* FileSystem.FileSystem;
  const databasePath = path.join(stateDir, DATABASE_FILE);
  const backupDirectory = path.join(baseDir, DATABASE_BACKUP_DIRECTORY);

  const removeBackups = (names: ReadonlyArray<string>) =>
    Effect.forEach(names, (name) => fileSystem.remove(path.join(backupDirectory, name)), {
      discard: true,
    });

  const backUp = Effect.gen(function* () {
    // Only a desktop app that never ran a local backend has no database.
    if (!(yield* fileSystem.exists(databasePath))) return;

    yield* fileSystem.makeDirectory(backupDirectory, { recursive: true, mode: 0o700 });
    const existing = yield* fileSystem.readDirectory(backupDirectory);
    yield* removeBackups(existing.filter((name) => name.endsWith(PARTIAL_SUFFIX)));

    // The timestamp comes first, so names sort by age.
    const timestamp = DateTime.formatIso(yield* DateTime.now).replace(/[:.]/g, "-");
    const target = path.join(backupDirectory, `${timestamp}_${appVersion}${BACKUP_SUFFIX}`);
    const partial = `${target}${PARTIAL_SUFFIX}`;
    yield* Effect.tryPromise({
      try: () => copyDatabase(databasePath, partial),
      catch: (cause) => new DesktopDatabaseBackupError({ cause }),
    }).pipe(
      Effect.andThen(fileSystem.rename(partial, target)),
      Effect.onError(() => fileSystem.remove(partial, { force: true }).pipe(Effect.ignore)),
    );

    const backups = (yield* fileSystem.readDirectory(backupDirectory))
      .filter((name) => name.endsWith(BACKUP_SUFFIX))
      .sort();
    yield* removeBackups(backups.slice(0, -KEPT_BACKUPS));
  }).pipe(
    Effect.mapError((error) =>
      error._tag === "DesktopDatabaseBackupError"
        ? error
        : new DesktopDatabaseBackupError({ cause: error }),
    ),
    Effect.withSpan("desktop.updates.backUpDatabase"),
  );

  return DesktopDatabaseBackup.of({ backUp });
});

export const layer = Layer.effect(DesktopDatabaseBackup, make);
