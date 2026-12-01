# AlwaysSmile — Business Operations SAAS Demo

**Project Status: Under Active Development**

AlwaysSmile is a Django-based business operations SAAS Demo incorporating inventory analytics, logistics monitoring, floor plan, merchandise planogram functionality amd price setting functionality. It can also be considered as a template for future usage. Heavily mentioned details regarding: scaling for research, AI backed support, academia and commerical usage demonstrate the potential of this application [[43](https://github.com/ishandutta2007/Awesome-Planogram-Management)]. Everything used to build is open sourced and will be open-source license for usage.

This repository is currently undergoing active development. Some features are operational, while others are being implemented, optimized, or refined.

## Project Features

- Inventory Management
- Inventory Analytics
- Logistics Dashboard
- Planogram
- Price Planner

## Development Notice

This is an active development repository and is not yet a finalized production release.

- Some functionality may be incomplete.
- Certain interfaces may contain development placeholders.
- Application architecture and implementation details may change.
- Existing database records and application functionality should be preserved when extending the system.

Message from the developer:

Not finished yet, will update when it's finished for usage (it's not a product, an open-sourced  demo and even template only).

Currently done: Logistics Dashboard, Customer Review Dashboard, Inventory Dashboard, Overview Dashboard.

Trying to finish (hardest part of this entire development, total of 2 things left to finish):
1. Merchandise Planogram Integration
This feature idea:
    1. Add/Delete a fixture to the location (multi-location setting), information still saved for users
    2. Continue browsing throughout, final save when ready
    3. Add/Remove product onto the fixture to the location (multi-location setting), information still saved for users
    4. Continue browsing throughout, final save when ready
    5. 2-Way Compatibility with the price planner, can set the price while placing to location or taking it off the location. Also aware of an omni-channel business.

2. Price Planning Tool, a catalogue combined with ability to set prices for an omni-channel business
    1. 2-Way Compatibility with the planogram, can set the price while placing to location or taking it off the location. Also aware of an omni-channel business.
    2. Save/Delete a product price, with all information still saved for users
    3. Continue browsing throughout, final save when ready
    4. The information should be present at the planogram side.

Will make this an open source tool license tool (lots of is MIT licenses, Python licenses (PSF license, Zero Clause BSD license) & public domain (SQlite) for ANY PURPOSE (commercial included use)). The tool does not have a overarching license, it is planned to respect all licenses of used technologies.

In other words (tl;dr), three license: MIT license, PSF license and Zero Clause BSD license.

Hope to launch completed version (not sure if it's possible to finish, from the developer: it feels really difficult right now). Speculation is welcome (it's public).

Only the essential is built; can be modified to scale; possibly become an AI-backed technology.

# Developer Message - Features Update (Remaining time to finish and Present All Project Status: ~48 hrs allowed)
Even with **two AIs (GPT-6 & duckduckai (GPT-6))** [see references], the project has reach a critical stage where the main branch has become something that cannot be used and hence, a recovery branch has been started to finish this project.

The project tech stack currently: tailwindcss, django, renovation, numpy, pandas, plotly.js, plotly, dummyJSON, hyperUI, vanilla js, and css [see references].

Remains:
1. The project final state has to be presented regardless of level of completion.

2. Only thing left: one page with 2 over-arching features. The merchandise planogram integration is partially complete and the price planning tool status is completely unknown.

The tech stack for these two features alone was only:
Django, vanilla js, css, tailwindcss, dummyJSON API, little SQlite, and renovation [see references].

### This has been very unusual experience where with this tech stack for only 1 page with 2 AIs [see references], it has reached this stage.

3. The project directory is confusing and messy. Any/general speculation is welcome.

### ~48 hrs, the final all features of the project will be presented and no extensions allowed for this project; For now, please speculate only; this has become extremely unstable.

### ~72 hrs, the project will have the completed README.md, references and licenses.

## Installation and Usage

Installation instructions, environment configuration, database setup, and application usage documentation will be provided in the finalized README.

## References and Acknowledgements

The references and acknowledgements section is currently under development.

Relevant libraries, frameworks, external APIs, datasets, documentation, and other resources will be properly acknowledged in the completed documentation.

References:
1. Github Docs, GitHub (Copyright 2026), Contributors, CC-BY-4.0-license, MIT license, https://github.com/github/docs
    1. CC BY 4.0 Attribution 4.0 International Deed, cc creative commons, https://creativecommons.org/licenses/by/4.0/
    2. CC0 1.0 CC0 1.0 Universal Deed, cc creative commons, https://creativecommons.org/publicdomain/zero/1.0/
2. Choose an open source license (Creative Commons Attribution 3.0 Unported License), Github, Inc. and You, https://choosealicense.com/
    1. Appendix (Creative Commons Attribution 3.0 Unported License), Github, Inc. and You, https://choosealicense.com/appendix/
    2. README (Creative Commons Attribution 3.0 Unported License, MIT License, github / choosealicense.com), Contributors, https://github.com/github/choosealicense.com
    3. CC BY 3.0 Attribution 3.0 Unported Deed, cc creative commons, https://creativecommons.org/licenses/by/3.0/deed.en
    4. MIT License (Creative Commons Attribution 3.0 Unported License), Github, Inc. and You, https://choosealicense.com/licenses/mit/
3. Sharing Openly, Sharing Globally, cc creative commons, https://creativecommons.org/cc-licenses/
    1. CC BY 4.0 Attribution 4.0 International Deed, cc creative commons, https://creativecommons.org/licenses/by/4.0/
4. What can I help with? OpenAI, OpenAI (© 2015–2026), https://openai.com/
    1. What’s on the agenda today? ChatGPT, https://chatgpt.com/
    2. Terms of Use, OpenAI (© 2015–2026 | Jan. 1, 2026), https://openai.com/policies/terms-of-use/
    3. Usage policies, OpenAI (© 2015–2026 | Oct. 29, 2025), https://openai.com/policies/usage-policies/
    4. Sharing & publication policy, OpenAI (© 2015–2026 | Nov. 14, 2022), https://openai.com/policies/sharing-publication-policy/
    5. GPT-6 and Intelligent UI in ChatGPT, ChatGPT GA (Oct. 7, 2026), GPT-6 Luna, https://openai.com/products/release-notes/?tags=chatgpt#CL-20261007-CHAT-526
    6. Introducing ChatGPT, OpenAI (Nov. 30, 2022), https://openai.com/index/chatgpt/
5. Duck.ai Privacy Policy and Terms of Service, DuckDuckGo (© 2026), https://duckduckgo.com/duckai/privacy-terms
    1. Used GPT-6 Luna (fast).
6. tailwindcss, Tailwind Labs, Inc., MIT license, contributors, https://github.com/tailwindlabs/tailwindcss
7. HyperUI, Mark Mead, Contributors, MIT license, https://github.com/markmead/hyperui?tab=MIT-1-ov-file
8. Free Fake REST API for Placeholder JSON Data, https://dummyjson.com/
    1. DummyJSON, Muhammad Ovi (Owais), Contributors, The MIT License (MIT), https://github.com/Ovi/DummyJSON/tree/master
9. Easily discover and navigate to multiple licenses in repositories (IMPROVEMENT), (May 26, 2022), GitHub, Inc. (© 2026), https://github.blog/changelog/2022-05-26-easily-discover-and-navigate-to-multiple-licenses-in-repositories/
10. Open source Plotly charting library (v3.6.0, MIT license, plotly/plotly.js), Alex Johnson (https://orcid.org/0000-0003-4623-4147), Étienne Tétreault-Pinard, Contributors, Mojtaba Samimi (Jun. 1, 2026), Plotly, Inc. (copyright 2025), 10.5281/zenodo.13964707, https://github.com/plotly/plotly.js
11. An Interactive, open-source, and browser-based graphing library for Python (MIT license, version: 7.2.0, cff-version 1.2.0), Nicolas Kruchten (https://orcid.org/0000-0002-8416-789X), Andrew Seier, Chris Parmer (Nov. 24, 2026), Plotly Technologies Inc. (Copyright (c) 2016-2026), https://github.com/plotly/plotly.py
    1. CC BY 4.0 Attribution 4.0 International Deed, cc creative commons, https://creativecommons.org/licenses/by/4.0/
12. Contributing to Plotly’s Graphing Libraries Documentation (plotly/graphing-library-docs, Creative Commons Legal Code Attribution 3.0 Unported), Plotly, Contributors, https://github.com/plotly/graphing-library-docs?tab=readme-ov-file
    1. CC BY 3.0 Attribution 3.0 Unported Deed, cc creative commons, https://creativecommons.org/licenses/by/3.0/deed.en
13. Matplotlib: A 2D graphics environment (MIT license, cff-version: 1.2.0), John D. Hunter (Jun. 18, 2007), https://github.com/matplotlib/matplotlib/
    1. J. D. Hunter, "Matplotlib: A 2D Graphics Environment", Computing in Science & Engineering, vol. 9, no. 3, pp. 90-95, 2007
14. Pandas is a powerful data structures for data analysis, time series, and statistics. (BSD-3-Clause, version 3.1.1, CC-BY-3.0, cff-version: 1.2.0), The pandas development team, Stéfan van der Walt, Jarrod Millman, https://github.com/pandas-dev/pandas
    1. Data structures for statistical computing in python, McKinney, Proceedings of the 9th Python in Science Conference, Volume 445, 2010.
    2. CC BY 3.0 Attribution 3.0 Unported Deed, cc creative commons, https://creativecommons.org/licenses/by/3.0/deed.en
    3. From pandas website, “Citing and logo”:  “@software{reback2020pandas,
author       = {The pandas development team},
title        = {pandas-dev/pandas: Pandas},
month        = Nov,
year         = 2026,
publisher    = {Zenodo},
version      = {latest},
doi          = {10.5281/zenodo.3509134},
url          = {https://doi.org/10.5281/zenodo.3509134}
}”
15. Array programming with {NumPy}, Harris, Charles R. and Millman, K. Jarrod and van der Walt, Stéfan J and Gommers, Ralf and Virtanen, Pauli and Cournapeau, David and Wieser, Eric and Taylor, Julian and Berg, Sebastian and Smith, Nathaniel J. and Kern, Robert and Picus, Matti and Hoyer, Stephan and van Kerkwijk, Marten H. and Brett, Matthew and Haldane, Allan and Fernández del Río, Jaime and Wiebe, Mark and Peterson, Pearu and Gérard-Marchant, Pierre and Sheppard, Kevin and Reddy, Tyler and Weckesser, Warren and Abbasi, Hameer and Gohlke, Christoph and Oliphant, Travis E. (2020),  NumPy Developers (Copyright (c) 2005-2026), https://github.com/numpy/numpy/tree/main?tab=License-1-ov-file
    1. Harris, C.R., Millman, K.J., van der Walt, S.J. et al. Array programming with NumPy. Nature 585, 357–362 (2020). DOI: 10.1038/s41586-020-2649-2. (Publisher link).
16. Attribution and copyright licensing, Mozilla Contributors (Feb. 19, 2025), CC-BY-SA 2.5, https://developer.mozilla.org/en-US/docs/MDN/Writing_guidelines/Attrib_copyright_license
    1. MDN contributors, https://developer.mozilla.org/en-US/docs/MDN/Writing_guidelines/Attrib_copyright_license/contributors.txt
    2. CC BY-SA 2.5 Attribution-ShareAlike 2.5 Generic Deed, cc creative commons, https://creativecommons.org/licenses/by-sa/2.5/
17. HTML: HyperText Markup Language, Mozilla Contributors (Dec. 22, 2025), CC-BY-SA 2.5, https://developer.mozilla.org/en-US/docs/Web/HTML
    1. MDN contributors, https://developer.mozilla.org/en-US/docs/Web/HTML/contributors.txt
    2. CC BY-SA 2.5 Attribution-ShareAlike 2.5 Generic Deed, cc creative commons, https://creativecommons.org/licenses/by-sa/2.5/
18. CSS: Cascading Style Sheets, Mozilla Contributors (Dec. 29, 2025), CC-BY-SA 2.5, https://developer.mozilla.org/en-US/docs/Web/CSS#reference
    1. MDN contributors, https://developer.mozilla.org/en-US/docs/Web/CSS/contributors.txt
    2. CC BY-SA 2.5 Attribution-ShareAlike 2.5 Generic Deed, cc creative commons, https://creativecommons.org/licenses/by-sa/2.5/
    3. CSS Snapshot 2026 W3C Group Note, World Wide Web Consortium (Copyright © 2026 | Jun. 22, 2026), https://www.w3.org/TR/css/
        1. Software and Document License - 2023, World Wide Web Consortium (Copyright © 2026), https://www.w3.org/copyright/software-license-2023/
        2. Overview.bs, https://github.com/w3c/csswg-drafts/blob/main/css-2026/Overview.bs
            1. csswg-drafts, Contributors, Types of Workflows, https://github.com/w3c/csswg-drafts/tree/main?tab=License-1-ov-file
            2. Software and Document License - 2023, World Wide Web Consortium (Copyright © 2026), https://www.w3.org/copyright/software-license-2023/
    4. CSS current work & how to participate, CSS SPECIFICATIONS, Bert Bos (Copyright © 1994–2026 W3C® | Jul. 29, 10:33:15 PM UTC, 2026), https://www.w3.org/Style/CSS/current-work
19. JavaScript technologies overview, Mozilla Contributors (Oct. 27, 2025), CC-BY-SA 2.5, https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/JavaScript_technologies_overview
    1. MDN contributors, https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/JavaScript_technologies_overview/contributors.txt
    2. CC BY-SA 2.5 Attribution-ShareAlike 2.5 Generic Deed, cc creative commons, https://creativecommons.org/licenses/by-sa/2.5/
20. Introduction, Mozilla Contributors (Jul. 8, 2026), CC-BY-SA 2.5, https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Introduction
    1. MDN contributors, https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Introduction/contributors.txt
    2. CC BY-SA 2.5 Attribution-ShareAlike 2.5 Generic Deed, cc creative commons, https://creativecommons.org/licenses/by-sa/2.5/
21. WHATWG – Intellectual Property Rights Policy, WHATWG (Apple, Google, Mozilla, Microsoft) (Copyright ©), CC BY 4.0 Attribution 4.0 International License, BSD 3-Clause License, https://whatwg.org/ipr-policy
    1. CC BY 4.0 Attribution 4.0 International Deed, cc creative commons, https://creativecommons.org/licenses/by/4.0/
    2. “[…] different license (or license waiver) is specified by the Steering Group.”
    3. W3C Patent Policy, W3C® (MIT, ERCIM, Keio, Beihang | Copyright © 2000-2004 | Feb. 5, 2004), https://www.w3.org/Consortium/Patent-Policy-20040205/
        1. Document license - 2023 version, World Wide Web Consortium (Copyright © 2026), https://www.w3.org/copyright/document-license-2023/
        2. Software and Document License - 2023, World Wide Web Consortium (Copyright © 2026), https://www.w3.org/copyright/software-license-2023/
    4. The WHATWG Steering Group, Copyright © WHATWG (Apple, Google, Mozilla, Microsoft), Contributors, CC BY 4.0 Attribution 4.0 International Deed, BSD 3-Clause License, https://github.com/whatwg/sg?tab=License-1-ov-file
        1. CC BY 4.0 Attribution 4.0 International Deed, cc creative commons, https://creativecommons.org/licenses/by/4.0/
        2. W3C Document License, https://github.com/whatwg/sg/blob/main/ThirdPartyNotices/W3CLicenses.md
22. WHATWG, People, https://github.com/whatwg
    1. HTML Standards, Copyright © WHATWG (Apple, Google, Mozilla, Microsoft), Contributors, CC BY 4.0 Attribution 4.0 International Deed, BSD 3-Clause License, https://github.com/whatwg/html?tab=readme-ov-file
        1. CC BY 4.0 Attribution 4.0 International Deed, cc creative commons, https://creativecommons.org/licenses/by/4.0/
    2. DOM Standard, Copyright © WHATWG (Apple, Google, Mozilla, Microsoft), Contributors, CC BY 4.0 Attribution 4.0 International Deed, BSD 3-Clause License, https://github.com/whatwg/dom?tab=readme-ov-file
        1. CC BY 4.0 Attribution 4.0 International Deed, cc creative commons, https://creativecommons.org/licenses/by/4.0/
23. Ecma TC39, People, https://github.com/tc39
    1. ECMAScript, Contributors, Intellectual Property Policy, Alternative Copyright License, MIT-Style License, https://github.com/tc39/ecma262?tab=readme-ov-file
        1. TC39 – How We Work, Contributors, https://github.com/tc39/ecma262?tab=readme-ov-file
            1. Intellectual Property Policy, TC39 and IP, https://github.com/tc39/ecma262?tab=readme-ov-file
        2. Ecma text copyright policy (Version 3), Ecma International (Dec. 2025), https://ecma-international.org/policies/by-ipr/ecma-text-copyright-policy/#alternative-copyright-notice
        3. Ecma International policy on submission, inclusion and licensing of software, Ecma International, https://ecma-international.org/policies/by-ipr/ecma-international-policy-on-submission-inclusion-and-licensing-of-software/
    2. ECMAScript Internationalization API Specification, Contributors, Intellectual Property Policy, Alternative Copyright License, MIT-Style License, https://github.com/tc39/ecma402?tab=License-1-ov-file
        1. TC39 – How We Work, Contributors, https://github.com/tc39/ecma262?tab=readme-ov-file
            1. Intellectual Property Policy, TC39 and IP, https://github.com/tc39/ecma262?tab=readme-ov-file
            2. Ecma text copyright policy (Version 3), Ecma International (Dec. 2025), https://ecma-international.org/policies/by-ipr/ecma-text-copyright-policy/#alternative-copyright-notice
            3. Ecma International policy on submission, inclusion and licensing of software, Ecma International, https://ecma-international.org/policies/by-ipr/ecma-international-policy-on-submission-inclusion-and-licensing-of-software/
    3. Test262: ECMAScript Test Suite (ECMA TR/104), Contributors, BSD License, https://github.com/tc39/test262?tab=readme-ov-file
24. World Wide Web Consortium, People, https://github.com/w3c
    1. Licensing Information, World Wide Web Consortium (Copyright © 2026), https://www.w3.org/standards/licensing/
    2. Types of documents W3C publishes, World Wide Web Consortium (Copyright © 2026), https://www.w3.org/standards/types/#NOTE
    3. wcag3, Contributors, W3C Document License, https://github.com/w3c/wcag3?tab=License-1-ov-file
        1. Document license - 2023 version, World Wide Web Consortium (Copyright © 2026), https://www.w3.org/copyright/document-license-2023/
    4. csswg-drafts, Contributors, Types of Workflows, https://github.com/w3c/csswg-drafts/tree/main?tab=License-1-ov-file
        1. Software and Document License - 2023, World Wide Web Consortium (Copyright © 2026), https://www.w3.org/copyright/software-license-2023/
25. WAI-ARIA: Authoring Practices Guide, Contributors, https://github.com/w3c/aria-practices?tab=License-1-ov-file
    1. Software and Document License - 2023, World Wide Web Consortium (Copyright © 2026), https://www.w3.org/copyright/software-license-2023/
26. Web specifications, Contributors, MIT License, CC0 license, https://github.com/w3c/browser-specs?tab=readme-ov-file
27. Open Source Software, W3C Systems Team, individual software authors, W3C® (Copyright © 1994-2024 | Jun. 9, 15:58:13, 2026), https://www.w3.org/Status.html
    1. Document license - 2023 version, World Wide Web Consortium (Copyright © 2026), https://www.w3.org/copyright/document-license-2023/
    2. Software and Document License - 2023, World Wide Web Consortium (Copyright © 2026), https://www.w3.org/copyright/software-license-2023/
28. cpython, Python Software Foundtation (Copyright © 2001, All rights reserved.), BeOpen.com (Copyright © 2000, All rights reserved.), Corporation for National Research Initiatives (Copyright © 1995-2001, All rights reserved.), Stichting Mathematisch Centrum. (Copyright © 1991-1995, All rights reserved.), Contributors, https://github.com/python/cpython?tab=License-1-ov-file
29. pythondotorg (Apache-2.0 License), Contributors, https://github.com/python/pythondotorg?tab=readme-ov-file
30. warehouse (Apache-2.0 License), Contributors, https://github.com/pypi/warehouse?tab=readme-ov-file
31. shadcn-django (MIT license). SarthakJariwala (Copyright (c) 2025), Contributors, https://github.com/SarthakJariwala/shadcn-django?tab=MIT-1-ov-file
32. pytailwindcss (MIT license), Tim Kamanin (Copyright (c) 2021), Contributors, https://github.com/timonweb/pytailwindcss
33. django-tailwind (MIT license), Tim Kamanin (Copyright (c) 2019), Contributors, https://github.com/timonweb/django-tailwind
34. django (BSD-3 Clause license, Python license),  Django Software Foundations and individual contributors (Copyright (c). All rights reserved.), contributors, Python Software Foundation (Copyright (c) 2001-present, All Rights Reserved), https://github.com/django/django?tab=License-2-ov-file
    1. djangoproject.com (BSD-3 Clause license), Django Software Foundations and individual contributors (Copyright (c). All rights reserved.), contributors, https://github.com/django/djangoproject.com?tab=BSD-3-Clause-1-ov-file
35. renovation (MIT license), Nikolay Lysenko (Copyright (c) 2023), Contributors, https://github.com/Nikolay-Lysenko/renovation
36. pyyaml (MIT license), Ingy döt Net (Copyright (c) 2017-2021), Kirill Simonov (Copyright (c) 2006-2016), Contributors, https://github.com/yaml/pyyaml
37. black (MIT license), Łukasz Langa (Copyright (c) 2018), Contributors, https://github.com/psf/black?tab=MIT-1-ov-file
38. vscode-black-formatter (MIT License), Microsoft Corporation., Contributors, https://github.com/microsoft/vscode-black-formatter?tab=MIT-1-ov-file
39. ruff (MIT license), Charles Marsh (Copyright (c) 2022), Contributors, https://github.com/astral-sh/ruff?tab=MIT-1-ov-file
40. editorconfig (MIT License), EditorConfig Team (Copyright (c), All rights reserved.), Contributors, https://github.com/editorconfig/editorconfig-vscode?tab=MIT-1-ov-file
41. requests (Apache-2.0 license), Contributors, https://github.com/psf/requests?tab=Apache-2.0-1-ov-file
42. Pillow (MIT-CMU License), Secret Labs AB (Copyright © 1997-2011), Fredrik Lundh and contributors (Copyright © 1995-2011), Jeffrey 'Alex' Clark and contributors (Copyright © 2010), Contributors, https://github.com/python-pillow/Pillow?tab=License-1-ov-file
43. Awesome-Planogram-Management, Ishan Dutta (MIT License & public domain / CC0), https://github.com/ishandutta2007/Awesome-Planogram-Management
44. ChatGPT Source Watch (MIT license, CC-BY-4.0),  Glenn 'devalias' Grant (https://www.devalias.net/) (Copyright (c) 2023), https://github.com/0xdevalias/chatgpt-source-watch
    1. CC BY 4.0 Attribution 4.0 International Deed, cc creative commons, https://creativecommons.org/licenses/by/4.0/
## Project Documentation

Comprehensive documentation, including installation instructions, feature descriptions, technical architecture, references, and acknowledgements, will be added before the first finalized release.

---

*This README is a temporary project overview and will be replaced with the completed project documentation.*
