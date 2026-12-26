import { toJpeg } from 'html-to-image';
import { stripBrokenAttributes } from './capture';

const escapeHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Editorial-page / inner-page style cuttings, built as plain DOM and saved as JPG.
// item.paragraphs holds the article text (see htmlToParagraphs).
export async function generateClassicCutting(item, catHindi, isFullArticle = false) {
    const paragraphs = item.paragraphs || [];
    const contentHtml = paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('');
    try {
        const container = document.createElement('div');
        container.style.position = 'absolute';
        container.style.left = '0';
        container.style.top = '0';
        container.style.zIndex = '-9999';
        container.style.width = '1000px';
        container.style.backgroundColor = '#FFFFFA'; // Newspaper grey background
        container.style.padding = '20px'; // Outer padding for the black border
        container.style.boxSizing = 'border-box';
        container.style.fontFamily = "'Noto Sans Devanagari', sans-serif";

        const innerBorder = document.createElement('div');
        innerBorder.style.border = 'none';
        innerBorder.style.padding = '20px';
        container.appendChild(innerBorder);

        // 1. Top Row: Category and Brand
        const catTagRow = document.createElement('div');
        catTagRow.style.display = 'flex';
        catTagRow.style.alignItems = 'center';
        catTagRow.style.marginTop = '-5px';
        catTagRow.style.marginBottom = '16px';
        catTagRow.style.fontFamily = 'sans-serif';
        catTagRow.style.fontSize = '12px';
        catTagRow.style.fontWeight = 'bold';

        const catBlock = document.createElement('div');
        catBlock.style.backgroundColor = '#000000';
        catBlock.style.color = '#fef08a'; // yellow-200
        catBlock.style.padding = '4px 10px';
        catBlock.style.textTransform = 'uppercase';
        catBlock.style.letterSpacing = '0.5px';
        catBlock.innerText = catHindi || 'न्यूज़';

        const separator = document.createElement('span');
        separator.innerText = '|';
        separator.style.color = '#dc2626'; // red-600
        separator.style.margin = '0 8px';
        separator.style.fontSize = '22px';
        separator.style.lineHeight = '1';
        separator.style.marginTop = '-4px';

        const tagLine = document.createElement('span');
        tagLine.innerText = 'हिंद भारत न्यूज़';
        tagLine.style.color = '#dc2626';
        tagLine.style.fontFamily = "'Noto Sans Devanagari', sans-serif";
        tagLine.style.fontSize = '18px';
        tagLine.style.fontWeight = 'bold';
        tagLine.style.lineHeight = '1';
        tagLine.style.marginTop = '2px';

        catTagRow.appendChild(catBlock);
        catTagRow.appendChild(separator);
        catTagRow.appendChild(tagLine);
        innerBorder.appendChild(catTagRow);

        // 2. Title (Aligned left, bold, large with dynamic font size)
        const titleEl = document.createElement('h1');
        const titleLen = item.title.length;
        let dynamicFontSize = '42px';
        if (titleLen > 140) {
            dynamicFontSize = '30px';
        } else if (titleLen > 110) {
            dynamicFontSize = '34px';
        } else if (titleLen > 80) {
            dynamicFontSize = '38px';
        }
        titleEl.style.fontSize = dynamicFontSize;
        titleEl.style.fontWeight = '900';
        titleEl.style.lineHeight = '1.05';
        titleEl.style.textAlign = 'left';
        titleEl.style.color = '#000000';
        titleEl.style.marginTop = '0px';
        titleEl.style.marginBottom = '4px';
        titleEl.innerText = item.title;
        innerBorder.appendChild(titleEl);

        // 3. Location and Author Row
        const metaRow = document.createElement('div');
        metaRow.style.marginTop = '0px';
        metaRow.style.marginBottom = '10px';
        metaRow.style.fontSize = '16px';
        metaRow.style.fontWeight = 'bold';
        metaRow.style.fontFamily = "'Noto Sans Devanagari', sans-serif";

        let authorName = ['admin', 'एडमिन'].includes(item.author?.toLowerCase()) ? 'विशेष संवाददाता' : (item.author || 'विशेष संवाददाता');

        metaRow.innerHTML = `<span style="color: #dc2626;">${escapeHtml(item.location || 'नई दिल्ली')}</span> <span style="color: #9ca3af; margin: 0 8px; font-weight: normal;">|</span> <span style="color: #6b7280; font-size: 14px; font-weight: 600;">${escapeHtml(authorName)}</span>`;

        // Global styles to prevent right overflow from WYSIWYG content
        const styleFix = document.createElement('style');
        styleFix.innerHTML = `
            .classic-cutting-content * {
                height: auto !important;
                word-wrap: break-word !important;
                word-break: break-word !important;
                hyphens: auto !important;
                -webkit-hyphens: auto !important;
                white-space: normal !important;
                box-sizing: border-box !important;
            }
            .classic-cutting-content p {
                margin-top: 0 !important;
                margin-bottom: 6px !important;
                padding: 0 !important;
                line-height: 1.4 !important;
            }
            .classic-cutting-content br {
                display: none !important;
            }
            .classic-cutting-content div {
                margin-top: 0 !important;
                margin-bottom: 6px !important;
            }
            .classic-cutting-content img {
                display: block;
                margin: 10px auto;
            }
        `;
        container.appendChild(styleFix);

        // Image
        let imgHTML = '';
        if (item.image) {
            const crossOrigin = !item.image.includes('chatgpt.com') ? 'crossOrigin="anonymous"' : '';
            imgHTML = `<div style="margin-bottom: 25px !important; break-inside: avoid;"><img src="${escapeHtml(item.image)}" style="width: 100%; max-height: 500px; object-fit: cover; border: 1px solid #000; display: block;" ${crossOrigin} /></div>`;
        }

        let leftContent, midContent, rightContent, doc, totalLength;

        if (isFullArticle) {
            const parser = new DOMParser();
            doc = parser.parseFromString(contentHtml, 'text/html');

            // Clean up empty tags and <br>s from WYSIWYG that cause extra spacing
            doc.querySelectorAll('p, div, span').forEach(el => {
                if (!el.textContent.trim() && !el.querySelector('img')) {
                    el.remove();
                }
            });
            doc.querySelectorAll('br').forEach(br => br.remove());

            // Remove embedded images so only the main image shows in cutting
            doc.querySelectorAll('img').forEach(img => img.remove());

            // Flatten paragraphs into a single continuous block of text
            doc.querySelectorAll('p, div').forEach(el => {
                const space = document.createTextNode(' ');
                el.appendChild(space);
                while (el.firstChild) {
                    el.parentNode.insertBefore(el.firstChild, el);
                }
                el.remove();
            });

            totalLength = doc.body.textContent.length;

            const flexContainer = document.createElement('div');
            flexContainer.style.display = 'flow-root';

            const leftCol = document.createElement('div');
            leftCol.style.float = 'left';
            leftCol.style.width = '32%';
            leftCol.style.paddingRight = '25px';
            leftCol.style.boxSizing = 'border-box';
            leftCol.id = 'leftCol-measure';
            leftCol.appendChild(metaRow);

            const hr = document.createElement('hr');
            hr.style.border = 'none';
            hr.style.borderTop = '1px solid #d1d5db';
            hr.style.marginBottom = '15px';
            hr.style.marginTop = '10px';
            leftCol.appendChild(hr);

            leftContent = document.createElement('div');
            leftContent.className = 'classic-cutting-content';
            leftContent.style.textAlign = 'justify';
            leftContent.style.fontSize = '16px';
            leftContent.style.lineHeight = '1.6';
            leftContent.style.fontFamily = 'inherit';
            leftCol.appendChild(leftContent);

            const rightCol = document.createElement('div');
            rightCol.style.float = 'right';
            rightCol.style.width = '68%';
            rightCol.id = 'rightCol-measure';

            if (item.image) {
                const imgDiv = document.createElement('div');
                imgDiv.style.marginTop = '20px';
                imgDiv.style.marginBottom = '18px';
                imgDiv.innerHTML = imgHTML;
                rightCol.appendChild(imgDiv);
            }

            const rightSplitter = document.createElement('div');
            rightSplitter.style.display = 'flow-root';

            midContent = document.createElement('div');
            midContent.className = 'classic-cutting-content';
            midContent.style.float = 'left';
            midContent.style.width = '48%';
            midContent.style.paddingRight = '25px';
            midContent.style.boxSizing = 'border-box';
            midContent.style.borderRight = '1px solid #d1d5db';
            midContent.style.textAlign = 'justify';
            midContent.style.fontSize = '16px';
            midContent.style.lineHeight = '1.6';
            midContent.style.fontFamily = 'inherit';

            rightContent = document.createElement('div');
            rightContent.className = 'classic-cutting-content';
            rightContent.style.float = 'right';
            rightContent.style.width = '48%';
            rightContent.style.paddingLeft = '5px';
            rightContent.style.boxSizing = 'border-box';
            rightContent.style.textAlign = 'justify';
            rightContent.style.fontSize = '16px';
            rightContent.style.lineHeight = '1.6';
            rightContent.style.fontFamily = 'inherit';

            rightSplitter.appendChild(midContent);
            rightSplitter.appendChild(rightContent);
            rightCol.appendChild(rightSplitter);

            flexContainer.appendChild(leftCol);
            flexContainer.appendChild(rightCol);
            innerBorder.appendChild(flexContainer);
        } else {
            innerBorder.appendChild(metaRow);
            const colsContainer = document.createElement('div');
            colsContainer.className = 'classic-cutting-content';
            colsContainer.style.columnCount = '3';
            colsContainer.style.columnGap = '25px';
            colsContainer.style.columnRule = '1px solid #d1d5db';
            colsContainer.style.textAlign = 'justify';
            colsContainer.style.fontSize = '22px';
            colsContainer.style.lineHeight = '1.6';
            colsContainer.innerHTML = `${imgHTML} <p style="margin: 0; display: inline;">${escapeHtml(paragraphs.join(' '))}</p><div style="height: 60px; width: 100%; clear: both;"></div>`;
            innerBorder.appendChild(colsContainer);
        }

        // Footer
        const footer = document.createElement('div');
        footer.style.clear = 'both';
        footer.style.marginTop = '25px';
        footer.style.paddingTop = '10px';
        footer.style.borderTop = '2px solid #000';
        footer.style.display = 'flex';
        footer.style.justifyContent = 'space-between';
        footer.style.fontSize = '14px';
        footer.style.fontWeight = 'bold';
        footer.innerHTML = `<span>हिंद भारत न्यूज़ • सच्ची खबर, बेबाक नजर</span> <span>www.hbnnews24.com</span>`;
        innerBorder.appendChild(footer);

        // Stop Google Translate from processing the clone
        container.setAttribute('translate', 'no');
        container.classList.add('skiptranslate');

        // Remove translation elements BEFORE appending to avoid html-to-image bugs
        container.querySelectorAll('.skiptranslate:not([translate="no"]), iframe, #google_translate_element').forEach(el => el.remove());
        container.querySelectorAll('font').forEach(el => {
            const textNode = document.createTextNode(el.innerText || '');
            el.parentNode.replaceChild(textNode, el);
        });

        document.body.appendChild(container);

        // Wait for image to load to ensure correct container height!
        const imgs = Array.from(container.querySelectorAll('img'));
        await Promise.all(imgs.map(img => {
            if (img.complete) return Promise.resolve();
            return new Promise((resolve) => {
                img.onload = resolve;
                img.onerror = resolve;
            });
        }));

        // BINARY SEARCH HEIGHT BALANCING WITH 3-WAY SPLIT
        if (isFullArticle && leftContent && midContent && rightContent && doc && totalLength) {
            let low = 0.2;
            let high = 0.8;
            let bestDiff = Infinity;
            let bestLeftHTML = '';
            let bestMidHTML = '';
            let bestRightHTML = '';

            const lColMeasure = document.getElementById('leftCol-measure');
            const rColMeasure = document.getElementById('rightCol-measure');

            if (lColMeasure && rColMeasure) {
                for (let i = 0; i < 7; i++) {
                    let mid = (low + high) / 2;
                    let target1 = totalLength * mid;
                    let remaining = totalLength - target1;
                    let target2 = target1 + (remaining / 2); // Split remaining 50/50

                    let currentLength = 0;
                    let state = 1; // 1: left, 2: mid, 3: right

                    const doc1 = document.createElement('div');
                    const doc2 = document.createElement('div');
                    const doc3 = document.createElement('div');

                    function traverse3(node, p1, p2, p3) {
                        if (node.nodeType === Node.TEXT_NODE) {
                            const text = node.textContent;
                            let remainingText = text;

                            while (remainingText.length > 0) {
                                let currentTarget = state === 1 ? target1 : (state === 2 ? target2 : Infinity);

                                if (currentLength + remainingText.length <= currentTarget) {
                                    if (state === 1) p1.appendChild(document.createTextNode(remainingText));
                                    else if (state === 2) p2.appendChild(document.createTextNode(remainingText));
                                    else p3.appendChild(document.createTextNode(remainingText));

                                    currentLength += remainingText.length;
                                    remainingText = '';
                                } else {
                                    const splitIndex = currentTarget - currentLength;
                                    let spaceIndex = remainingText.indexOf(' ', splitIndex);
                                    if (spaceIndex === -1) spaceIndex = splitIndex;
                                    if (spaceIndex === 0 && remainingText.length > 0) spaceIndex = 1;

                                    const chunk = remainingText.substring(0, spaceIndex);
                                    remainingText = remainingText.substring(spaceIndex);

                                    if (state === 1) p1.appendChild(document.createTextNode(chunk));
                                    else if (state === 2) p2.appendChild(document.createTextNode(chunk));
                                    else p3.appendChild(document.createTextNode(chunk));

                                    currentLength += chunk.length;
                                    state++;
                                }
                            }
                        } else if (node.nodeType === Node.ELEMENT_NODE) {
                            const c1 = node.cloneNode(false);
                            const c2 = node.cloneNode(false);
                            const c3 = node.cloneNode(false);

                            if (state <= 1) p1.appendChild(c1);
                            if (state <= 2) p2.appendChild(c2);
                            p3.appendChild(c3);

                            Array.from(node.childNodes).forEach(child => traverse3(child, c1, c2, c3));
                        }
                    }

                    Array.from(doc.body.childNodes).forEach(child => traverse3(child, doc1, doc2, doc3));

                    // Clean up empty tags generated by the traverse clone logic
                    [doc1, doc2, doc3].forEach(d => {
                        Array.from(d.querySelectorAll('p, div, span')).reverse().forEach(el => {
                            if (!el.textContent.trim() && !el.querySelector('img')) {
                                el.remove();
                            }
                        });
                    });

                    leftContent.innerHTML = doc1.innerHTML;
                    midContent.innerHTML = doc2.innerHTML;
                    rightContent.innerHTML = doc3.innerHTML;

                    let diff = lColMeasure.offsetHeight - rColMeasure.offsetHeight;
                    if (Math.abs(diff) < bestDiff) {
                        bestDiff = Math.abs(diff);
                        bestLeftHTML = doc1.innerHTML;
                        bestMidHTML = doc2.innerHTML;
                        bestRightHTML = doc3.innerHTML;
                    }

                    if (diff < 0) {
                        low = mid; // left is shorter
                    } else {
                        high = mid; // left is taller
                    }
                }
                leftContent.innerHTML = bestLeftHTML;
                midContent.innerHTML = bestMidHTML;
                rightContent.innerHTML = bestRightHTML;
            }
        }

        // Inject Google Fonts directly to ensure html-to-image embeds them properly
        const fontStyle = document.createElement('style');
        fontStyle.innerHTML = `@import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;500;600;700;900&family=Yatra+One&display=swap');`;
        container.appendChild(fontStyle);

        // Safely disable any cross-origin stylesheets that prevent cssRules access
        const allLinks = Array.from(document.querySelectorAll('link[rel="stylesheet"]'));
        const badLinks = allLinks.filter(link => {
            try {
                // This will throw a SecurityError if the stylesheet is cross-origin without CORS
                const rules = link.sheet ? link.sheet.cssRules : null;
                return false; // It's accessible
            } catch (e) {
                return true; // It threw an error, so it's a bad link
            }
        });
        badLinks.forEach(link => link.setAttribute('disabled', 'true'));

        // Extra wait for layout stabilization and fonts
        await document.fonts.ready;
        await new Promise(resolve => setTimeout(resolve, 800));

        stripBrokenAttributes(container);
        const dataUrl = await toJpeg(container, {
            quality: 0.95,
            backgroundColor: '#FFFFFA',
            pixelRatio: 2
        });

        // Re-enable stylesheets
        badLinks.forEach(link => link.removeAttribute('disabled'));

        document.body.removeChild(container);

        const link = document.createElement('a');
        link.href = dataUrl;
        const cleanTitle = item.title.replace(/[^a-zA-Z0-9\u0900-\u097F]/g, '_').substring(0, 30);
        link.download = `HBN24_Classic_Cutting_${cleanTitle}.jpg`;
        link.click();
    } catch (error) {
        console.error("Error generating classic cutting:", error);
        const temp = document.body.querySelector('div[style*="-9999"]');
        if (temp) document.body.removeChild(temp);
        throw error;
    }
}
