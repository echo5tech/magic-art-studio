const fs = require('fs');

// Read as a standard module since it's valid JS
let fileText = fs.readFileSync('./js/templates-extra.js', 'utf8');
let jsonText = fileText.replace('const extraTemplates = ', '').replace(/;$/, '').trim();
let extraArray = JSON.parse(jsonText);

let mainContent = fs.readFileSync('./js/templates.js', 'utf8');

let targetStr = '    }\n  ];\n\n  // Helper';
let replacementStr = '    },\n';

for (let i = 0; i < extraArray.length; i++) {
  let item = extraArray[i];
  // Indent SVGs properly
  let svgStr = item.svg.replace(/\n/g, '\n      ');
  replacementStr += `    {
      id: '${item.id}',
      name: '${item.name}',
      category: '${item.category}',
      svg: \`${item.svg}\`
    }${i === extraArray.length - 1 ? '' : ','}\n`;
}
replacementStr += '  ];\n\n  // Helper';

let updatedContent = mainContent.replace(targetStr, replacementStr);
if (updatedContent === mainContent) {
  console.log("Failed to find replacement target string!");
  process.exit(1);
}
fs.writeFileSync('./js/templates.js', updatedContent);
console.log('Successfully injected ' + extraArray.length + ' templates into templates.js');
