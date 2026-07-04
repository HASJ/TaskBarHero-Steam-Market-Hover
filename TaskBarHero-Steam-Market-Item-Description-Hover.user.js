// ==UserScript==
// @name         Steam Market Hover Description & Price Book (Task Bar Hero)
// @namespace    http://tampermonkey.net/
// @version      2.1
// @description  Shows item description and buy/sell tables on hovering item cards in Steam Market.
// @author       Dudu
// @match        *://steamcommunity.com/market/search*
// @match        *://steamcommunity.com/market/
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    const CACHE = {};
    let activeRequestUrl = null;

    // Create Tooltip DOM Element
    const tooltip = document.createElement('div');
    tooltip.style.cssText = `
        position: absolute;
        z-index: 100000;
        background: #1b2838;
        border: 1px solid #2a475e;
        border-radius: 4px;
        padding: 15px;
        color: #acb2b8;
        font-family: Arial, Helvetica, sans-serif;
        font-size: 12px;
        max-width: 600px;
        max-height: calc(100vh - 40px);
        overflow-y: auto;
        box-shadow: 0 4px 15px rgba(0,0,0,0.5);
        display: none;
        pointer-events: none; /* Mouse moves pass through, preventing glitchy flashing */
    `;
    document.body.appendChild(tooltip);

    // Smart Positioning within Browser Limits
    function positionTooltip(e) {
        const xOffset = 20;
        const yOffset = 20;

        const viewportWidth = window.innerWidth;
        const viewportHeight = window.innerHeight;
        const scrollX = window.scrollX;
        const scrollY = window.scrollY;

        const tooltipWidth = tooltip.offsetWidth;
        const tooltipHeight = tooltip.offsetHeight;

        // Default position: Bottom-Right of cursor
        let left = e.pageX + xOffset;
        let top = e.pageY + yOffset;

        // Flip left if it overflows the right edge
        if (left + tooltipWidth > scrollX + viewportWidth) {
            left = e.pageX - tooltipWidth - xOffset;
        }
        // Clamp horizontal coordinate to viewport boundary
        left = Math.max(scrollX + 10, Math.min(left, scrollX + viewportWidth - tooltipWidth - 10));

        // Flip top if it overflows the bottom edge
        if (top + tooltipHeight > scrollY + viewportHeight) {
            top = e.pageY - tooltipHeight - yOffset;
        }
        // Clamp vertical coordinate to viewport boundary
        top = Math.max(scrollY + 10, Math.min(top, scrollY + viewportHeight - tooltipHeight - 10));

        tooltip.style.left = left + 'px';
        tooltip.style.top = top + 'px';
    }

    // Main mouseover delegate
    document.body.addEventListener('mouseenter', async (e) => {
        const card = e.target.closest('a[href*="/market/listings/3678970/"]');
        if (!card) return;

        const url = card.href;
        activeRequestUrl = url;

        tooltip.style.display = 'block';
        tooltip.innerHTML = '<span style="color:#66c0f4;">Loading item details...</span>';
        positionTooltip(e);

        card.addEventListener('mousemove', positionTooltip);
        card.addEventListener('mouseleave', handleLeave);

        try {
            const data = await getOrFetchItemData(url);
            if (activeRequestUrl !== url) return;

            renderTooltip(data);
            positionTooltip(e); // Recalculate layout size bounds after data loads
        } catch (err) {
            console.error("Hover script error:", err);
            if (activeRequestUrl === url) {
                tooltip.innerHTML = '<span style="color:#ff3333;">Failed to load details.</span>';
            }
        }
    }, true);

    function handleLeave(e) {
        activeRequestUrl = null;
        tooltip.style.display = 'none';
        e.currentTarget.removeEventListener('mousemove', positionTooltip);
        e.currentTarget.removeEventListener('mouseleave', handleLeave);
    }

    async function getOrFetchItemData(url) {
        if (CACHE[url]) return CACHE[url];

        // 1. Fetch item page
        const response = await fetch(url);
        const htmlText = await response.text();
        const doc = new DOMParser().parseFromString(htmlText, 'text/html');

        // 2. Extract item metadata (Name, stats, slots, rarity)
        const nameHeader = doc.querySelector('h2');
        let metadataHtml = '';
        if (nameHeader && nameHeader.parentElement) {
            const metadataClone = nameHeader.parentElement.cloneNode(true);
            metadataHtml = metadataClone.innerHTML;
        }

        // 3. Extract pre-rendered buy/sell order book tables
        let orderBookHtml = '';
        const orderBookContainer = getOrderBookContainer(doc);
        if (orderBookContainer) {
            const orderBookClone = orderBookContainer.cloneNode(true);
            orderBookClone.querySelectorAll('button').forEach(btn => btn.remove());
            orderBookHtml = orderBookClone.innerHTML;
        }

        const itemData = { metadataHtml, orderBookHtml };
        CACHE[url] = itemData;
        return itemData;
    }

    function getOrderBookContainer(doc) {
        const buyButton = doc.querySelector('button[data-accent-color="green"]') || 
                          [...doc.querySelectorAll('button')].find(b => b.textContent.trim().match(/Buy|Comprar/i));
        const sellButton = doc.querySelector('button[data-accent-color="blue"]') || 
                           [...doc.querySelectorAll('button')].find(b => b.textContent.trim().match(/Sell|Vender/i));
        
        if (buyButton && sellButton) {
            let parent = buyButton.parentElement;
            while (parent) {
                if (parent.contains(sellButton)) {
                    return parent;
                }
                parent = parent.parentElement;
            }
        }
        return null;
    }

    function renderTooltip(data) {
        let content = '';
        if (data.metadataHtml) {
            content += `<div>${data.metadataHtml}</div>`;
        }
        if (data.orderBookHtml) {
            if (content) {
                content += '<hr style="border: 0; border-top: 1px solid #2a475e; margin: 15px 0;" />';
            }
            content += `<div style="display: block;">${data.orderBookHtml}</div>`;
        }
        tooltip.innerHTML = content || '<span style="color:#ff3333;">No description available.</span>';
    }
})();
