package com.logisproafrica.app;

import static org.junit.Assert.*;
import org.junit.Test;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.RGBLuminanceSource;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import com.google.zxing.qrcode.QRCodeWriter;
import java.net.InetAddress;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;

public class ScannerTargetTest {
    private static final String HEX = "0123456789abcdef".repeat(4);

    private ScannerTarget target(String host) throws Exception {
        return new ScannerTarget(host, 8443, HEX, HEX, false);
    }

    @Test public void privateAddressesOnly() throws Exception {
        for (String bad : new String[]{"127.0.0.1","172.32.0.1","172.15.0.4","169.254.1.1","8.8.8.8",
            "192.168.00.1","192.168.1.256","192.168.1.1:8443","10.1.2.3/path","localhost","::1","10.0.1.2@example.org"}) {
            assertThrows(IllegalArgumentException.class, () -> target(bad));
        }
        for (String ip : new String[]{"172.16.0.1","172.31.255.1","10.2.3.4","192.168.1.1"})
            assertEquals(ip, target(ip).url.getHost());
        assertThrows(IllegalArgumentException.class, () -> new ScannerTarget("10.0.0.1",0,HEX,HEX,false));
        assertThrows(IllegalArgumentException.class, () -> new ScannerTarget("10.0.0.1",8443,HEX,"../",true));
        assertThrows(IllegalArgumentException.class, () -> new ScannerTarget("10.0.0.1",8443,"123",HEX,true));
    }

    @Test public void sameWifiPrefixOnly() throws Exception {
        InetAddress local = InetAddress.getByName("192.168.1.129");
        assertTrue(target("192.168.1.130").sameSubnet(local,25));
        for(String last : new String[]{"127","128","129","255"})
            assertFalse(target("192.168.1."+last).sameSubnet(local,25));
        assertFalse(target("192.168.2.2").sameSubnet(local,24));
        assertFalse(target("192.168.1.1").sameSubnet(local,0));
        assertFalse(target("192.168.1.1").sameSubnet(InetAddress.getByName("::1"),64));
    }

    @Test public void refusesOverbroadNetworksAndReservedEndpoints() throws Exception {
        assertFalse(target("192.168.1.10").sameSubnet(InetAddress.getByName("192.0.2.1"),8));
        assertFalse(target("172.16.0.2").sameSubnet(InetAddress.getByName("172.16.0.1"),11));
        assertTrue(target("172.16.0.2").sameSubnet(InetAddress.getByName("172.16.0.1"),12));
        for (String bad : new String[]{"10.0.0.0","10.0.0.255"})
            assertFalse(target("10.0.0.1").sameSubnet(InetAddress.getByName(bad),24));
    }

    @Test public void verifyPublicCertificateByExactDerDigest() throws Exception {
        TrustManagerFactory tmf=TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
        tmf.init((KeyStore)null);
        for(X509Certificate cert : ((X509TrustManager)tmf.getTrustManagers()[0]).getAcceptedIssuers()){
            try { cert.checkValidity(); } catch(CertificateException invalid) { continue; }
            StringBuilder digest=new StringBuilder();
            for(byte b : MessageDigest.getInstance("SHA-256").digest(cert.getEncoded()))digest.append(String.format("%02X",b));
            new ScannerTarget("10.0.0.1",8443,digest.toString(),HEX,false).check(cert);
            assertThrows(CertificateException.class,()->target("10.0.0.1").check(cert));
            return;
        }
        fail("No valid public root in test JVM");
    }

    @Test public void offlineQR() throws Exception {
        String path="https://10.2.3.4:8443/api/scanner/pair/"+HEX;
        assertEquals(path,target("10.2.3.4").url.toString());
        assertEquals(path+"/upload",new ScannerTarget("10.2.3.4",8443,HEX,HEX,true).url.toString());
        String text="{\"v\":1,\"host\":\"10.2.3.4\",\"port\":8443,\"fingerprint\":\""+HEX+"\",\"token\":\""+HEX+"\"}";
        int size=400;
        BitMatrix matrix=new QRCodeWriter().encode(text,BarcodeFormat.QR_CODE,size,size);
        int[] pixels=new int[size*size];
        for(int i=0;i<pixels.length;i++)pixels[i]=matrix.get(i%size,i/size)?0xff000000:0xffffffff;
        RGBLuminanceSource image=new RGBLuminanceSource(size,size,pixels);
        assertEquals(text,new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(image))).getText());
    }
}
