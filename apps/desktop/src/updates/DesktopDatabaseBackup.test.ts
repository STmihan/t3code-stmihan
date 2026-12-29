import * as NodeSqlite from "node:sqlite";

import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, describe, it } from "@effect/vitest";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";

import * as DesktopConfig from "../app/DesktopConfig.ts";
import * as DesktopEnvironment from "../app/DesktopEnvironment.ts";
import * as DesktopDatabaseBackup from "./DesktopDatabaseBackup.ts";

const layerBackup = (home: string, platform: NodeJS.Platform) =>
  DesktopDatabaseBackup.layer.pipe(
    Layer.provide(
      DesktopEnvironment.layer({
        dirname: "/repo/apps/desktop/src",
        homeDirectory: home,
        platform,
        processArch: "x64",
        appVersion: "1.2.3",
        appPath: "/repo",
        isPackaged: true,
        resourcesPath: "/missing/resources",
        runningUnderArm64Translation: false,
      }),
    ),
    Layer.provide(DesktopConfig.layerTest({ T3CODE_HOME: home })),
  );

const setup = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const home = yield* fs.makeTempDirectoryScoped({ prefix: "t3-desktop-db-backup-" });
  const stateDir = path.join(home, "userdata");
  yield* fs.makeDirectory(stateDir);
  return {
    databasePath: path.join(stateDir, "statev2.sqlite"),
    backupDirectory: path.join(home, DesktopDatabaseBackup.DATABASE_BACKUP_DIRECTORY),
    backUp: Effect.gen(function* () {
      yield* (yield* DesktopDatabaseBackup.DesktopDatabaseBackup).backUp;
    }).pipe(Effect.provide(layerBackup(home, yield* HostProcess.Platform))),
  };
});

describe("DesktopDatabaseBackup", () => {
  it.live("copies rows that are still in the WAL and keeps the two newest backups", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { databasePath, backupDirectory, backUp } = yield* setup;
      yield* fs.makeDirectory(backupDirectory, { recursive: true });
      const older = [
        "2026-01-01T00-00-00-000Z_1.2.1.sqlite",
        "2026-01-02T00-00-00-000Z_1.2.2.sqlite",
      ];
      for (const name of [...older, "2026-01-03T00-00-00-000Z_1.2.2.sqlite.partial"]) {
        yield* fs.writeFileString(path.join(backupDirectory, name), "");
      }

      const live = new NodeSqlite.DatabaseSync(databasePath);
      live.exec("PRAGMA journal_mode = WAL; CREATE TABLE messages (text TEXT);");
      live.exec("INSERT INTO messages VALUES ('kept')");
      yield* backUp.pipe(Effect.ensuring(Effect.sync(() => live.close())));

      const backups = (yield* fs.readDirectory(backupDirectory)).sort();
      assert.lengthOf(backups, 2);
      assert.equal(backups[0], older[1]);
      assert.match(backups[1]!, /_1\.2\.3\.sqlite$/);
      const copy = new NodeSqlite.DatabaseSync(path.join(backupDirectory, backups[1]!), {
        readOnly: true,
      });
      assert.equal(copy.prepare("SELECT text FROM messages").get()?.text, "kept");
      copy.close();
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.live("fails without leaving a file when the database cannot be read", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const { databasePath, backupDirectory, backUp } = yield* setup;
      yield* fs.writeFileString(databasePath, "not a database".repeat(1_000));

      const error = yield* Effect.flip(backUp);
      assert.equal(error._tag, "DesktopDatabaseBackupError");
      assert.deepEqual(yield* fs.readDirectory(backupDirectory), []);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
