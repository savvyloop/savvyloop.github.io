const fs = require('node:fs/promises');
const path = require('node:path');

const studyRoot = path.resolve(__dirname, '../../studymaterial');
const outputPath = path.join(studyRoot, 'library.json');
const repositoryRoot = path.resolve(studyRoot, '..');

async function collectFiles(directory) {
    const entries = await fs.readdir(directory, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));

    const files = [];
    for (const entry of entries) {
        if (entry.name.startsWith('.')) continue;

        const absolutePath = path.join(directory, entry.name);
        const relativePath = path.relative(repositoryRoot, absolutePath).split(path.sep).join('/');
        if (relativePath === 'studymaterial/index.html' || relativePath === 'studymaterial/library.json') continue;

        if (entry.isDirectory()) {
            files.push(...await collectFiles(absolutePath));
        } else if (entry.isFile()) {
            const stat = await fs.stat(absolutePath);
            files.push({ path: relativePath, type: 'blob', size: stat.size });
        }
    }

    return files;
}

async function main() {
    const tree = await collectFiles(studyRoot);
    await fs.writeFile(outputPath, `${JSON.stringify({ tree }, null, 2)}\n`);
}

main().catch(error => {
    console.error('Unable to generate the study material library:', error);
    process.exitCode = 1;
});
