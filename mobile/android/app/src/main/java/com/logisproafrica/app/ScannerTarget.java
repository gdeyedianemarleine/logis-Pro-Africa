package com.logisproafrica.app;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.URL;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;

// Les données du QR sont non fiables. Ne jamais résoudre un nom fourni par le QR.
final class ScannerTarget {
    final String host;
    private final int address;
    private final byte[] digest = new byte[32];
    final URL url;

    ScannerTarget(String host, int port, String fingerprint, String token, boolean upload) throws Exception {
        if (port < 1 || port > 65535 || !host.matches("(?:[0-9]{1,3}\\.){3}[0-9]{1,3}") ||
            !fingerprint.matches("[a-fA-F0-9]{64}") || !token.matches("[a-fA-F0-9]{64}")) {
            throw new IllegalArgumentException();
        }
        int parsed = 0;
        for (String part : host.split("\\.")) {
            int n = Integer.parseInt(part);
            if (n > 255 || !Integer.toString(n).equals(part)) throw new IllegalArgumentException();
            parsed = (parsed << 8) | n;
        }
        if ((parsed >>> 24) != 10 && (parsed >>> 20) != 0xac1 && (parsed >>> 16) != 0xc0a8)
            throw new IllegalArgumentException();
        this.host = host;
        this.address = parsed;
        for (int i = 0; i < digest.length; i++)
            digest[i] = (byte) Integer.parseInt(fingerprint.substring(i*2, i*2+2), 16);
        url = new URL("https", host, port, "/api/scanner/pair/" + token + (upload ? "/upload" : ""));
    }

    boolean sameSubnet(InetAddress local, int prefix) {
        // Le réseau entier doit rester dans le bloc RFC 1918 du poste.
        int minimum = (address >>> 24) == 10 ? 8 : (address >>> 20) == 0xac1 ? 12 : 16;
        if (!(local instanceof Inet4Address) || prefix < minimum || prefix > 30) return false;
        int ip = 0;
        for (byte part : local.getAddress()) ip = (ip << 8) | (part & 255);
        int mask = -1 << (32 - prefix);
        int subnet = ip & mask;
        return ip != subnet && ip != (subnet | ~mask) && address != ip && (address & mask) == subnet &&
            address != subnet && address != (subnet | ~mask);
    }

    void check(X509Certificate leaf) throws CertificateException {
        leaf.checkValidity();
        try {
            byte[] actual = MessageDigest.getInstance("SHA-256").digest(leaf.getEncoded());
            if (!MessageDigest.isEqual(digest, actual)) throw new CertificateException();
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new CertificateException();
        }
    }
}
