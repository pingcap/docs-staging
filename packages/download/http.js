import axios from "axios";
import dotenv from "dotenv";
import nPath, { resolve } from "path";
import sig from "signale";
import fs from "fs";
import { formatError, installErrorSanitizer } from "./redact.js";

dotenv.config();

const GITHUB_AUTHORIZATION_TOKEN = process.env.GITHUB_AUTHORIZATION_TOKEN;
const baseURL = "https://api.github.com";
const defaultHeaders = {
  Accept: "application/vnd.github.v3+json",
};

export const http = axios.create({
  baseURL,
  headers: GITHUB_AUTHORIZATION_TOKEN
    ? {
        ...defaultHeaders,
        Authorization: `token ${GITHUB_AUTHORIZATION_TOKEN}`,
      }
    : defaultHeaders,
});
// Strip config/headers/raw request from AxiosErrors so the token never
// reaches logs or unhandled-rejection output.
installErrorSanitizer(http);

export function getContent(repo, ref, path) {
  const url = nPath.join(`/repos/${repo}/contents`, path);

  sig.start(`Get content(ref: ${ref}) from:`, url);

  return http.get(url, {
    params: {
      ref,
    },
  });
}

export function compare(repo, base, head) {
  const url = `/repos/${repo}/compare/${base}...${head}`;

  sig.info(`Compare: ${base}...${head}`);

  return http.get(url);
}

export function downloadFile(reqUrl, fileName = "") {
  // Use the shared instance (absolute reqUrl overrides baseURL) so the
  // error sanitizer interceptor applies here too.
  return http({
    method: "GET",
    url: reqUrl,
    responseType: "stream",
  })
    .then((res) => {
      if (res.status == 200) {
        fileName = fileName || reqUrl.split("/").pop();
        const dir = resolve(fileName);
        sig.start(`Download file(fileName: ${fileName}) reqUrl:${reqUrl}`);

        const writeStream = fs.createWriteStream(dir);

        res.data.pipe(writeStream);

        return new Promise((resolve, reject) => {
          writeStream.on("finish", () => {
            sig.success("download completed");
            resolve();
          });

          writeStream.on("error", (err) => {
            sig.error("Failed to save file:", formatError(err));
            reject(err);
          });

          res.data.on("error", (err) => {
            sig.error("Failed to download data:", formatError(err));
            reject(err);
          });
        });
      } else {
        sig.error(`ERROR >> ${res.status}`);
      }
    })
    .catch((err) => {
      sig.error("Download failed:", formatError(err));
    });
}

/**
 * Download latest github repo archive(zip) file by specified repo and branch.
 * @param {string} repo Github repo: pingcap/docs
 * @param {string} ref branch name: master, release-6.0
 * @param {string} fileName output zip file name
 * @returns Promise
 */
export function getArchiveFile(repo, ref, fileName) {
  const url = `https://api.github.com/repos/${repo}/zipball/${ref}`;
  sig.start(`Get content(ref: ${ref}) from:`, url);
  return downloadFile(url, fileName);
}
