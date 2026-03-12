#!/usr/bin/env python3
"""
HTML Inliner - Convert any HTML to fully self-contained version
Downloads and embeds all external resources (fonts, CSS, JS, images)
Perfect for html2image, screenshots, and offline use
"""

import re
import requests
import base64
from urllib.parse import urljoin, urlparse
from bs4 import BeautifulSoup
import sys
import os

class HTMLInliner:
    def __init__(self, timeout=30):
        self.timeout = timeout
        self.session = requests.Session()
        self.session.headers.update({
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        })
    
    def download_resource(self, url):
        """Download a resource and return its content"""
        try:
            print(f"  Downloading: {url}")
            response = self.session.get(url, timeout=self.timeout)
            response.raise_for_status()
            return response.content
        except Exception as e:
            print(f"  ⚠ Failed to download {url}: {e}")
            return None
    
    def encode_base64(self, content, mime_type):
        """Encode content as base64 data URI"""
        b64 = base64.b64encode(content).decode('utf-8')
        return f"data:{mime_type};base64,{b64}"
    
    def get_mime_type(self, url):
        """Guess MIME type from URL extension"""
        ext_map = {
            '.woff2': 'font/woff2',
            '.woff': 'font/woff',
            '.ttf': 'font/ttf',
            '.otf': 'font/otf',
            '.eot': 'application/vnd.ms-fontobject',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.png': 'image/png',
            '.gif': 'image/gif',
            '.svg': 'image/svg+xml',
            '.webp': 'image/webp',
            '.css': 'text/css',
            '.js': 'application/javascript',
        }
        
        ext = os.path.splitext(urlparse(url).path)[1].lower()
        return ext_map.get(ext, 'application/octet-stream')
    
    def inline_google_fonts_css(self, css_url):
        """Download Google Fonts CSS and inline all font files"""
        print(f"\n📦 Processing Google Fonts: {css_url}")
        
        # Download the CSS
        css_content = self.download_resource(css_url)
        if not css_content:
            return None
        
        css_text = css_content.decode('utf-8')
        
        # Find all font URLs in the CSS
        font_urls = re.findall(r'url\((https://[^)]+)\)', css_text)
        
        # Download and inline each font
        for font_url in font_urls:
            font_content = self.download_resource(font_url)
            if font_content:
                mime_type = self.get_mime_type(font_url)
                data_uri = self.encode_base64(font_content, mime_type)
                css_text = css_text.replace(font_url, data_uri)
        
        return css_text
    
    def inline_css(self, css_url, base_url):
        """Download CSS and inline all resources within it"""
        print(f"\n📦 Processing CSS: {css_url}")
        
        css_content = self.download_resource(css_url)
        if not css_content:
            return None
        
        css_text = css_content.decode('utf-8')
        
        # Find all URLs in the CSS (fonts, images, etc)
        url_pattern = r'url\(["\']?([^"\')]+)["\']?\)'
        urls = re.findall(url_pattern, css_text)
        
        for url in urls:
            # Skip data URIs
            if url.startswith('data:'):
                continue
            
            # Make absolute URL
            absolute_url = urljoin(base_url, url)
            
            # Download and inline
            content = self.download_resource(absolute_url)
            if content:
                mime_type = self.get_mime_type(absolute_url)
                data_uri = self.encode_base64(content, mime_type)
                css_text = css_text.replace(url, data_uri)
        
        return css_text
    
    def inline_javascript(self, js_url):
        """Download JavaScript file"""
        print(f"\n📦 Processing JS: {js_url}")
        js_content = self.download_resource(js_url)
        if js_content:
            return js_content.decode('utf-8')
        return None
    
    def inline_image(self, img_url):
        """Download and encode image as base64"""
        print(f"\n📦 Processing Image: {img_url}")
        img_content = self.download_resource(img_url)
        if img_content:
            mime_type = self.get_mime_type(img_url)
            return self.encode_base64(img_content, mime_type)
        return None
    
    def process_html(self, html_content, base_url=''):
        """Process HTML and inline all external resources"""
        soup = BeautifulSoup(html_content, 'html.parser')
        
        # Process Google Fonts links
        print("\n" + "="*60)
        print("STEP 1: Processing Google Fonts")
        print("="*60)
        for link in soup.find_all('link', href=True):
            href = link['href']
            if 'fonts.googleapis.com' in href or 'fonts.gstatic.com' in href:
                # Convert Google Fonts link to inline CSS
                absolute_url = urljoin(base_url, href)
                css_content = self.inline_google_fonts_css(absolute_url)
                
                if css_content:
                    # Replace link with style tag
                    style_tag = soup.new_tag('style')
                    style_tag.string = css_content
                    link.replace_with(style_tag)
                    print("  ✓ Inlined Google Fonts CSS")
        
        # Process external CSS files
        print("\n" + "="*60)
        print("STEP 2: Processing External CSS")
        print("="*60)
        for link in soup.find_all('link', rel='stylesheet', href=True):
            href = link['href']
            if not href.startswith('data:'):
                absolute_url = urljoin(base_url, href)
                css_content = self.inline_css(absolute_url, absolute_url)
                
                if css_content:
                    style_tag = soup.new_tag('style')
                    style_tag.string = css_content
                    link.replace_with(style_tag)
                    print("  ✓ Inlined CSS")
        
        # Process inline CSS with external resources
        print("\n" + "="*60)
        print("STEP 3: Processing Inline CSS")
        print("="*60)
        for style in soup.find_all('style'):
            if style.string:
                css_text = style.string
                
                # Find URLs in inline CSS
                url_pattern = r'url\(["\']?(https?://[^"\')]+)["\']?\)'
                urls = re.findall(url_pattern, css_text)
                
                for url in urls:
                    if 'fonts.gstatic.com' in url or 'fonts.googleapis.com' in url:
                        # Download and inline fonts
                        content = self.download_resource(url)
                        if content:
                            mime_type = self.get_mime_type(url)
                            data_uri = self.encode_base64(content, mime_type)
                            css_text = css_text.replace(url, data_uri)
                            print(f"  ✓ Inlined font from CSS")
                
                style.string = css_text
        
        # Process external JavaScript
        print("\n" + "="*60)
        print("STEP 4: Processing External JavaScript")
        print("="*60)
        for script in soup.find_all('script', src=True):
            src = script['src']
            if not src.startswith('data:'):
                absolute_url = urljoin(base_url, src)
                js_content = self.inline_javascript(absolute_url)
                
                if js_content:
                    script['src'] = ''
                    script.string = js_content
                    del script['src']
                    print("  ✓ Inlined JavaScript")
        
        # Process images
        print("\n" + "="*60)
        print("STEP 5: Processing Images")
        print("="*60)
        for img in soup.find_all('img', src=True):
            src = img['src']
            if not src.startswith('data:'):
                absolute_url = urljoin(base_url, src)
                data_uri = self.inline_image(absolute_url)
                
                if data_uri:
                    img['src'] = data_uri
                    print("  ✓ Inlined image")
        
        return str(soup)
    
    def inline_from_file(self, input_file, output_file):
        """Read HTML from file, inline resources, and save"""
        print(f"\n{'='*60}")
        print(f"HTML INLINER")
        print(f"{'='*60}")
        print(f"Input:  {input_file}")
        print(f"Output: {output_file}")
        
        with open(input_file, 'r', encoding='utf-8') as f:
            html_content = f.read()
        
        # Get base URL from file directory
        base_url = f"file://{os.path.dirname(os.path.abspath(input_file))}/"
        
        inlined_html = self.process_html(html_content, base_url)
        
        with open(output_file, 'w', encoding='utf-8') as f:
            f.write(inlined_html)
        
        print(f"\n{'='*60}")
        print(f"✓ SUCCESS!")
        print(f"{'='*60}")
        print(f"Saved to: {output_file}")
        
        # Show file sizes
        input_size = os.path.getsize(input_file)
        output_size = os.path.getsize(output_file)
        print(f"Input size:  {input_size:,} bytes")
        print(f"Output size: {output_size:,} bytes")
        print(f"Increase:    {output_size - input_size:,} bytes ({output_size/input_size:.1f}x)")
        
        return output_file
    
    def inline_from_url(self, url, output_file):
        """Download HTML from URL, inline resources, and save"""
        print(f"\n{'='*60}")
        print(f"HTML INLINER")
        print(f"{'='*60}")
        print(f"URL:    {url}")
        print(f"Output: {output_file}")
        
        html_content = self.download_resource(url)
        if not html_content:
            print("Failed to download HTML")
            return None
        
        html_text = html_content.decode('utf-8')
        inlined_html = self.process_html(html_text, url)
        
        with open(output_file, 'w', encoding='utf-8') as f:
            f.write(inlined_html)
        
        print(f"\n{'='*60}")
        print(f"✓ SUCCESS!")
        print(f"{'='*60}")
        print(f"Saved to: {output_file}")
        
        return output_file


def main():
    # if len(sys.argv) < 3:
    #     print("Usage:")
    #     print("  python html_inliner.py <input.html> <output.html>")
    #     print("  python html_inliner.py <url> <output.html>")
    #     print("\nExample:")
    #     print("  python html_inliner.py animation.html animation_inlined.html")
    #     print("  python html_inliner.py https://example.com output.html")
    #     sys.exit(1)
    
    input_path =  'test.html'
    output_path = 'test_inlined.html'
    
    inliner = HTMLInliner()
    
    if input_path.startswith('http://') or input_path.startswith('https://'):
        inliner.inline_from_url(input_path, output_path)
    else:
        inliner.inline_from_file(input_path, output_path)


if __name__ == '__main__':
    main()