import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  FlatList,
  Modal,
  Dimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { auth, db } from '../../services/firebase';

const { width } = Dimensions.get('window');

export default function JobsPaymentHistoryScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState<any[]>([]);
  const [selectedPayment, setSelectedPayment] = useState<any | null>(null);

  useEffect(() => {
    fetchPayments();
  }, []);

  const fetchPayments = async () => {
    try {
      const userId = auth.currentUser?.uid;
      if (!userId) return;

      const q = query(
        collection(db, 'payments'),
        where('userId', '==', userId)
      );
      
      const querySnapshot = await getDocs(q);
      const fetched: any[] = [];
      querySnapshot.forEach((doc) => {
        fetched.push({ id: doc.id, ...doc.data() });
      });

      // Sort by date descending
      const sortedPayments = fetched.sort((a, b) => {
        const dateA = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : 0;
        const dateB = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : 0;
        return dateB - dateA;
      });

      setPayments(sortedPayments);
    } catch (error) {
      console.error('Error fetching payments:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (createdAt: any) => {
    if (!createdAt) return 'N/A';
    try {
      let date: Date;
      if (createdAt.seconds) {
        date = new Date(createdAt.seconds * 1000);
      } else {
        date = new Date(createdAt);
      }
      return date.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch (e) {
      return 'N/A';
    }
  };

  const renderPaymentItem = ({ item }: { item: any }) => (
    <TouchableOpacity 
      style={styles.paymentCard} 
      onPress={() => setSelectedPayment(item)}
      activeOpacity={0.7}
    >
      <View style={styles.cardHeader}>
        <View style={styles.iconBox}>
          <Ionicons 
            name="receipt-outline" 
            size={20} 
            color="#bc36ad" 
          />
        </View>
        <View style={styles.cardInfo}>
          <Text style={styles.planName} numberOfLines={1}>
            {item.description || 'Meesent Payment'}
          </Text>
          <Text style={styles.planDuration}>
            ID: {item.paymentId || 'N/A'}
          </Text>
        </View>
        <Text style={styles.planPrice}>₹{item.amount}</Text>
      </View>

      <View style={styles.cardDivider} />

      <View style={styles.cardFooter}>
        <Text style={styles.dateText}>{formatDate(item.createdAt)}</Text>
        <View style={styles.statusBadge}>
          <View style={styles.statusDot} />
          <Text style={styles.statusText}>SUCCESS</Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1 }}>
        
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color="#1e293b" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Payment History</Text>
          <TouchableOpacity onPress={fetchPayments} style={styles.refreshBtn}>
            <Ionicons name="refresh" size={20} color="#bc36ad" />
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={styles.loader}>
            <ActivityIndicator size="large" color="#bc36ad" />
            <Text style={styles.loadingText}>Loading transactions...</Text>
          </View>
        ) : (
          <FlatList
            data={payments}
            keyExtractor={(item) => item.id}
            renderItem={renderPaymentItem}
            contentContainerStyle={[styles.listContent, { paddingBottom: 50 + insets.bottom }]}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Ionicons name="receipt-outline" size={64} color="#cbd5e1" />
                <Text style={styles.emptyTitle}>No Transactions Found</Text>
                <Text style={styles.emptyDesc}>You haven't made any purchases or campaign promotions yet.</Text>
              </View>
            }
          />
        )}

        {/* Invoice Modal */}
        <Modal
          visible={!!selectedPayment}
          transparent
          animationType="fade"
          onRequestClose={() => setSelectedPayment(null)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeaderInner}>
                <Text style={styles.modalTitle}>Receipt / Invoice</Text>
                <TouchableOpacity onPress={() => setSelectedPayment(null)} style={styles.closeBtn}>
                  <Ionicons name="close" size={24} color="#64748b" />
                </TouchableOpacity>
              </View>

              {selectedPayment && (
                <ScrollView showsVerticalScrollIndicator={false}>
                  <View style={styles.receiptContainer}>
                    <View style={styles.receiptStatusBox}>
                      <Ionicons name="checkmark-circle" size={48} color="#10b981" />
                      <Text style={styles.receiptStatusText}>Payment Successful</Text>
                      <Text style={styles.receiptAmount}>₹{selectedPayment.amount}</Text>
                    </View>

                    <View style={styles.receiptDetails}>
                      <ReceiptRow label="Payment For" value={selectedPayment.description || 'Pincode Ad Campaign'} />
                      {selectedPayment.plan && (
                        <ReceiptRow label="Plan Option" value={selectedPayment.plan === 'week' ? 'Weekly' : 'Monthly'} />
                      )}
                      {selectedPayment.pincodeCount !== undefined && (
                        <ReceiptRow label="Target Area Size" value={`${selectedPayment.pincodeCount} Pincode(s)`} />
                      )}
                      <ReceiptRow label="Transaction ID" value={selectedPayment.paymentId || 'N/A'} />
                      <ReceiptRow label="Payment Date" value={formatDate(selectedPayment.createdAt)} />
                      <ReceiptRow label="Status" value="Success" valueColor="#10b981" />
                    </View>

                    <View style={styles.dashedDivider} />

                    <View style={styles.invoiceFooter}>
                      <Text style={styles.footerNote}>Thank you for using Meesent Jobs!</Text>
                      <Text style={styles.footerSupport}>For queries, contact support@meesent.com</Text>
                    </View>
                  </View>
                </ScrollView>
              )}
            </View>
          </View>
        </Modal>

      </SafeAreaView>
    </View>
  );
}

const ReceiptRow = ({ label, value, valueColor }: any) => (
  <View style={styles.receiptRow}>
    <Text style={styles.receiptLabel}>{label}</Text>
    <Text style={[styles.receiptValue, valueColor ? { color: valueColor } : {}]}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'space-between', 
    paddingHorizontal: 20, 
    paddingVertical: 15,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  backBtn: { 
    width: 40, 
    height: 40, 
    borderRadius: 20,
    backgroundColor: '#f8fafc',
    alignItems: 'center', 
    justifyContent: 'center' 
  },
  refreshBtn: { 
    width: 40, 
    height: 40, 
    borderRadius: 20,
    backgroundColor: '#fdf4ff',
    alignItems: 'center', 
    justifyContent: 'center' 
  },
  headerTitle: { fontSize: 18, fontWeight: '900', color: '#1e293b' },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { fontSize: 14, color: '#64748b', marginTop: 12, fontWeight: '600' },
  listContent: { padding: 20 },
  paymentCard: { 
    backgroundColor: 'white', 
    borderRadius: 20, 
    padding: 16, 
    marginBottom: 15,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOpacity: 0.02,
    shadowRadius: 10,
    elevation: 2
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center' },
  iconBox: { 
    width: 42, 
    height: 42, 
    borderRadius: 12, 
    backgroundColor: '#fdf4ff',
    alignItems: 'center', 
    justifyContent: 'center' 
  },
  cardInfo: { flex: 1, marginLeft: 12, marginRight: 8 },
  planName: { fontSize: 14, fontWeight: 'bold', color: '#1e293b' },
  planDuration: { fontSize: 11, color: '#94a3b8', marginTop: 2, fontWeight: '600' },
  planPrice: { fontSize: 16, fontWeight: '900', color: '#1e293b' },
  cardDivider: { height: 1, backgroundColor: '#f1f5f9', marginVertical: 12 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dateText: { fontSize: 11, color: '#94a3b8', fontWeight: '600' },
  statusBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#dcfce7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, gap: 4 },
  statusDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#10b981' },
  statusText: { fontSize: 9, fontWeight: 'bold', color: '#166534' },
  
  emptyContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: 100, paddingHorizontal: 30 },
  emptyTitle: { fontSize: 18, fontWeight: 'bold', color: '#475569', marginTop: 15 },
  emptyDesc: { fontSize: 13, color: '#94a3b8', textAlign: 'center', marginTop: 8, lineHeight: 20 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
  modalContent: { backgroundColor: 'white', borderRadius: 24, padding: 20, maxHeight: '80%', borderWidth: 1, borderColor: '#e2e8f0' },
  modalHeaderInner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', paddingBottom: 15 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: { fontSize: 18, fontWeight: '900', color: '#1e293b' },
  receiptContainer: { paddingBottom: 10 },
  receiptStatusBox: { alignItems: 'center', marginBottom: 20 },
  receiptStatusText: { fontSize: 16, fontWeight: 'bold', color: '#10b981', marginTop: 10 },
  receiptAmount: { fontSize: 32, fontWeight: '900', color: '#1e293b', marginTop: 5 },
  receiptDetails: { backgroundColor: '#f8fafc', borderRadius: 16, padding: 15, gap: 12, borderWidth: 1, borderColor: '#e2e8f0' },
  receiptRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  receiptLabel: { fontSize: 12, color: '#64748b', fontWeight: '600' },
  receiptValue: { fontSize: 12, color: '#1e293b', fontWeight: 'bold', flex: 1, textAlign: 'right', marginLeft: 15 },
  dashedDivider: { height: 1, borderWidth: 1, borderColor: '#e2e8f0', borderStyle: 'dashed', marginVertical: 20 },
  invoiceFooter: { alignItems: 'center' },
  footerNote: { fontSize: 12, fontWeight: 'bold', color: '#bc36ad' },
  footerSupport: { fontSize: 10, color: '#94a3b8', marginTop: 4, fontWeight: '600' },
});
