import { readFile } from "node:fs/promises";
import ts from "typescript";

const modules = new Map();
async function moduleUrl(url) {
  if (!modules.has(url.href))
    modules.set(
      url.href,
      (async () => {
        const source = await readFile(url, "utf8");
        let { outputText } = ts.transpileModule(source, {
          compilerOptions: { module: ts.ModuleKind.ESNext },
        });
        for (const match of outputText.matchAll(/from "(\.[^"]+)"/g)) {
          const dependency = await moduleUrl(new URL(`${match[1]}.ts`, url));
          outputText = outputText.replaceAll(
            `from "${match[1]}"`,
            `from "${dependency}"`,
          );
        }
        return `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`;
      })(),
    );
  return modules.get(url.href);
}

/** Load the real rule modules and their imports without a separate compiled test build. */
export async function loadRuleModule(name) {
  return import(
    await moduleUrl(
      new URL(
        `../src/${name === "metronome" ? "audio" : "game"}/${name}.ts`,
        import.meta.url,
      ),
    )
  );
}
