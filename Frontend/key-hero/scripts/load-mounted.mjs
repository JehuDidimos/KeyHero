import { readFile, access } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const require = createRequire(import.meta.url);
const modules = new Map();

async function moduleUrl(url) {
  if (!modules.has(url.href)) {
    modules.set(
      url.href,
      (async () => {
        const source = await readFile(url, "utf8");
        let { outputText } = ts.transpileModule(source, {
          compilerOptions: {
            module: ts.ModuleKind.ESNext,
            jsx: ts.JsxEmit.ReactJSX,
          },
        });
        outputText = outputText.replace(
          /^import ["'][^"']+\.css["'];?\s*$/gm,
          "",
        );
        for (const match of outputText.matchAll(/from "([^"]+)"/g)) {
          let dependency;
          if (/\.(wav|mp3)$/.test(match[1])) {
            const assetUrl = new URL(match[1], url).href;
            dependency = `data:text/javascript;base64,${Buffer.from(`export default ${JSON.stringify(assetUrl)}`).toString("base64")}`;
          } else if (match[1].startsWith(".")) {
            let target = new URL(`${match[1]}.ts`, url);
            try {
              await access(target);
            } catch {
              target = new URL(`${match[1]}.tsx`, url);
            }
            dependency = await moduleUrl(target);
          } else {
            dependency = pathToFileURL(require.resolve(match[1])).href;
          }
          outputText = outputText.replaceAll(
            `from "${match[1]}"`,
            `from "${dependency}"`,
          );
        }
        return `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`;
      })(),
    );
  }
  return modules.get(url.href);
}

/** Mount real hooks/components with the existing Node runner and React instance. */
export async function loadMountedModule(path) {
  return import(await moduleUrl(new URL(`../src/${path}`, import.meta.url)));
}
