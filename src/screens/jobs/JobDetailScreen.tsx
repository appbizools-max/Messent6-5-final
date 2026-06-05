import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Dimensions,
  Share,
  StatusBar,
  ActivityIndicator,
  Linking,
  Alert,
} from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import { Ionicons, MaterialCommunityIcons, FontAwesome5 } from '@expo/vector-icons';
import { db, auth, storage } from '../../services/firebase';
import { doc, updateDoc, increment, onSnapshot, collection, query, where, getDocs, deleteDoc, addDoc, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

const { width } = Dimensions.get('window');

const JobDetailScreen = () => {
  const { t } = useTranslation();
  const route = useRoute();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { jobId } = route.params as { jobId: string };
  const [job, setJob] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isSaved, setIsSaved] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const [activeTab, setActiveTab] = useState(t('job_detail.job_details_tab'));
  const [imageLoaded, setImageLoaded] = useState(false);
  const [resumeUploading, setResumeUploading] = useState(false);
  const [resumeUrl, setResumeUrl] = useState<string | null>(null);
  const [hasApplied, setHasApplied] = useState(false);

  const formatDate = (timestamp: any) => {
    if (!timestamp) return 'Recently';
    try {
      const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
      if (isNaN(date.getTime())) return 'Recently';
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch (e) {
      return 'Recently';
    }
  };

  useEffect(() => {
    if (!jobId) {
      setLoading(false);
      return;
    }

    const userId = auth.currentUser?.uid;

    // Set up real-time listener for job details
    const unsubscribe = onSnapshot(doc(db, 'jobs', jobId), (doc) => {
      if (doc.exists()) {
        const data = doc.data();
        setJob({ id: doc.id, ...data });
      } else {
        console.warn("Job document does not exist");
      }
      setLoading(false);
    }, (error) => {
      console.error("Error listening to job details:", error);
      setLoading(false);
    });

    // Check if Saved
    let unsubscribeSaved = () => { };
    if (userId) {
      const qSaved = query(collection(db, 'saved_jobs'), where('userId', '==', userId), where('jobId', '==', jobId));
      unsubscribeSaved = onSnapshot(qSaved, (snapshot) => {
        setIsSaved(!snapshot.empty);
      });
    }

    // Check if Favorite
    let unsubscribeFav = () => { };
    if (userId) {
      const qFav = query(collection(db, 'favorite_jobs'), where('userId', '==', userId), where('jobId', '==', jobId));
      unsubscribeFav = onSnapshot(qFav, (snapshot) => {
        setIsFavorite(!snapshot.empty);
      });
    }

    // Check if already applied / uploaded resume
    let unsubscribeApp = () => { };
    if (userId) {
      const qApp = query(collection(db, 'job_applications'), where('userId', '==', userId), where('jobId', '==', jobId));
      unsubscribeApp = onSnapshot(qApp, (snapshot) => {
        if (!snapshot.empty) {
          const appDoc = snapshot.docs[0].data();
          setHasApplied(true);
          setResumeUrl(appDoc.resumeUrl || null);
        } else {
          setHasApplied(false);
          setResumeUrl(null);
        }
      });
    }

    // Increment View Count (one-time action)
    const updateViewCount = async () => {
      try {
        await updateDoc(doc(db, 'jobs', jobId), { viewCount: increment(1) });
      } catch (err) {
        console.warn("View count increment failed", err);
      }
    };
    updateViewCount();

    return () => {
      unsubscribe();
      unsubscribeSaved();
      unsubscribeFav();
      unsubscribeApp();
    };
  }, [jobId]);

  const toggleSave = async () => {
    const userId = auth.currentUser?.uid;
    if (!userId) return;

    try {
      if (isSaved) {
        // Remove
        const q = query(collection(db, 'saved_jobs'), where('userId', '==', userId), where('jobId', '==', jobId));
        const snap = await getDocs(q);
        snap.forEach(async (d) => await deleteDoc(d.ref));
      } else {
        // Add
        await addDoc(collection(db, 'saved_jobs'), {
          userId,
          jobId,
          createdAt: serverTimestamp()
        });
      }
    } catch (error) {
      console.error("Toggle save error:", error);
    }
  };

  const toggleFavorite = async () => {
    const userId = auth.currentUser?.uid;
    if (!userId) return;

    try {
      if (isFavorite) {
        // Remove
        const q = query(collection(db, 'favorite_jobs'), where('userId', '==', userId), where('jobId', '==', jobId));
        const snap = await getDocs(q);
        snap.forEach(async (d) => await deleteDoc(d.ref));
      } else {
        // Add
        await addDoc(collection(db, 'favorite_jobs'), {
          userId,
          jobId,
          createdAt: serverTimestamp()
        });
      }
    } catch (error) {
      console.error("Toggle favorite error:", error);
    }
  };

  const handleApply = async () => {
    if (!job) return;

    const userId = auth.currentUser?.uid;
    if (userId) {
      // Track application
      const q = query(collection(db, 'job_applications'), where('userId', '==', userId), where('jobId', '==', jobId));
      const snap = await getDocs(q);
      if (snap.empty) {
        await addDoc(collection(db, 'job_applications'), {
          userId,
          jobId,
          company: job.company,
          title: job.title,
          appliedVia: 'WhatsApp',
          status: 'Applied',
          createdAt: serverTimestamp()
        });
      }
    }

    await updateDoc(doc(db, 'jobs', jobId), { whatsappClicks: increment(1) });
    const phoneNumber = job.contactNumber || '';
    const message = `Hello, I'm interested in the "${job.title}" position at ${job.company}.`;
    const url = `whatsapp://send?phone=${phoneNumber}&text=${encodeURIComponent(message)}`;
    try {
      if (phoneNumber) {
        const supported = await Linking.canOpenURL(url);
        if (supported) { await Linking.openURL(url); }
      } else if (job.applyLink) {
        await Linking.openURL(job.applyLink);
      }
    } catch (error) {
      console.error("Error opening link:", error);
    }

    // Navigate to applications screen
    navigation.goBack();
  };

  const handleCall = async () => {
    if (!job) return;

    const userId = auth.currentUser?.uid;
    if (userId) {
      // Track application
      const q = query(collection(db, 'job_applications'), where('userId', '==', userId), where('jobId', '==', jobId));
      const snap = await getDocs(q);
      if (snap.empty) {
        await addDoc(collection(db, 'job_applications'), {
          userId,
          jobId,
          company: job.company,
          title: job.title,
          appliedVia: 'Call',
          status: 'Applied',
          createdAt: serverTimestamp()
        });
      }
    }

    await updateDoc(doc(db, 'jobs', jobId), { callClicks: increment(1) });
    const phoneNumber = job.contactNumber || '';
    try {
      if (phoneNumber) {
        const url = `tel:${phoneNumber}`;
        const supported = await Linking.canOpenURL(url);
        if (supported) { await Linking.openURL(url); }
      }
    } catch (error) {
      console.error("Error opening phone:", error);
    }

    // Navigate to applications screen
    navigation.goBack();
  };

  const handleUploadResume = async () => {
    const userId = auth.currentUser?.uid;
    if (!userId) {
      Alert.alert('Login Required', 'Please log in to apply for jobs.');
      return;
    }

    try {
      // Request permission
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'We need access to your gallery to upload a resume image.');
        return;
      }

      // Launch image picker
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      setResumeUploading(true);
      const uri = result.assets[0].uri;

      // Convert image URI to blob
      const response = await fetch(uri);
      const blob = await response.blob();

      // Upload to storage
      const filename = `resumes/${userId}/${jobId}_${Date.now()}.jpg`;
      const storageRef = ref(storage, filename);
      await uploadBytes(storageRef, blob);

      // Get download URL
      const downloadUrl = await getDownloadURL(storageRef);

      // Save/Update job application doc
      const q = query(
        collection(db, 'job_applications'),
        where('userId', '==', userId),
        where('jobId', '==', jobId)
      );
      const snap = await getDocs(q);

      if (snap.empty) {
        await addDoc(collection(db, 'job_applications'), {
          userId,
          jobId,
          company: job.company,
          title: job.title,
          appliedVia: 'Resume',
          resumeUrl: downloadUrl,
          status: 'Applied',
          createdAt: serverTimestamp(),
        });
      } else {
        const appDocRef = snap.docs[0].ref;
        await updateDoc(appDocRef, {
          resumeUrl: downloadUrl,
          appliedVia: 'Resume',
          status: 'Applied',
          updatedAt: serverTimestamp(),
        });
      }

      setResumeUrl(downloadUrl);
      Alert.alert('Success', 'Your resume has been uploaded successfully!');
    } catch (error) {
      console.error('Error uploading resume:', error);
      Alert.alert('Error', 'Failed to upload resume. Please try again.');
    } finally {
      setResumeUploading(false);
    }
  };

  const onShare = async () => {
    if (!job) return;
    try {
      await Share.share({
        message: t('job_detail.share_message', { title: job.title, company: job.company }),
      });
    } catch (error) {
      console.error(error.message);
    }
  };

  if (loading) return (
    <View style={styles.loaderContainer}><ActivityIndicator size="large" color="#bc36ad" /></View>
  );

  if (!job) return (
    <View style={styles.errorContainer}><Text>Job not found</Text></View>
  );

  const renderBullets = (text: string) => {
    if (!text) return null;
    return text.split('\n').filter(l => l.trim()).map((line, i) => (
      <View key={i} style={styles.bulletRow}>
        <View style={styles.bulletDot} />
        <Text style={styles.bulletText}>{line.replace('•', '').trim()}</Text>
      </View>
    ));
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={28} color="#1e293b" />
        </TouchableOpacity>
        <View style={styles.headerRight}>
          <TouchableOpacity style={styles.headerBtn} onPress={toggleFavorite}>
            <Ionicons name={isFavorite ? "heart" : "heart-outline"} size={22} color={isFavorite ? "#ef4444" : "#1e293b"} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.headerBtn} onPress={toggleSave}>
            <Ionicons name={isSaved ? "bookmark" : "bookmark-outline"} size={22} color={isSaved ? "#bc36ad" : "#1e293b"} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.headerBtn} onPress={onShare}>
            <Ionicons name="share-social-outline" size={22} color="#1e293b" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 160 + insets.bottom }}>
        {/* Company Header Info */}
        <View style={styles.topSection}>
          <View style={styles.logoWrapper}>
            <View style={styles.logoContainer}>
              {job.imageUrl ? (
                <Image 
                  source={{ uri: job.imageUrl }} 
                  style={styles.logoImage}
                  onLoad={() => setImageLoaded(true)}
                  onError={() => setImageLoaded(true)}
                  resizeMode="cover"
                />
              ) : (
                <MaterialCommunityIcons name="alpha-t-box" size={50} color="#bc36ad" />
              )}
            </View>
          </View>

          <View style={styles.verifiedRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={styles.verifiedBadgeMini}>
                <Ionicons name="checkmark-sharp" size={10} color="#10b981" />
                <Text style={styles.verifiedTextMini}>{t('job_detail.verified')}</Text>
              </View>
              {job.isUrgentHiring && (
                <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#fef3c7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 }}>
                  <Ionicons name="flash" size={10} color="#d97706" />
                  <Text style={{ color: '#d97706', fontSize: 11, fontWeight: '700', marginLeft: 4 }}>Urgent Hiring</Text>
                </View>
              )}
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 6 }}>
            <Text style={styles.jobTitleMain}>{job.title || "Junior Software Developer"}</Text>
            {(job.isGenuineVerified || job.isVerified) && (
              <Ionicons name="checkmark-circle" size={20} color="#10b981" />
            )}
          </View>

          <View style={styles.companyNameRow}>
            <Text style={styles.companyNameMain}>{job.company || "Tech Solutions Pvt. Ltd."}</Text>
            <MaterialCommunityIcons name="check-decagram" size={18} color="#bc36ad" style={{ marginLeft: 4 }} />
          </View>

          {job.companyRating ? (
            <View style={styles.ratingRow}>
              <Ionicons name="star" size={16} color="#f59e0b" />
              <Text style={styles.ratingValue}>{job.companyRating}</Text>
              <Text style={styles.reviewCount}>({(job.reviewsCount || 0)} {t('job_detail.reviews')})</Text>
            </View>
          ) : null}
        </View>

        {/* Info Icons Row */}
        <View style={styles.infoRow}>
          <View style={styles.infoItem}>
            <Ionicons name="location-outline" size={18} color="#64748b" />
            <Text style={styles.infoText}>{job.location || "Bangalore"}</Text>
          </View>
          {job.address && (
            <View style={styles.infoItem}>
              <Ionicons name="map-outline" size={18} color="#64748b" />
              <Text style={styles.infoText}>{job.address}</Text>
            </View>
          )}
          <View style={styles.infoItem}>
            <Ionicons name="briefcase-outline" size={18} color="#64748b" />
            <Text style={styles.infoText}>{job.type || "Full Time"}</Text>
          </View>
          <View style={styles.infoItem}>
            <Ionicons name="time-outline" size={18} color="#64748b" />
            <Text style={styles.infoText}>{job.experience || "1-3 Years"}</Text>
          </View>
          <View style={styles.infoItem}>
            <Ionicons name="wallet-outline" size={18} color="#64748b" />
            <Text style={styles.infoText}>{job.salary || "₹3 - 6 LPA"}</Text>
          </View>
        </View>

        {/* Match Banner */}
        <View style={styles.matchBanner}>
          <LinearGradient colors={['#faf5ff', '#faf5ff']} style={styles.matchGradient}>
            <View style={styles.matchIconBg}>
              <MaterialCommunityIcons name="star-four-points" size={18} color="#bc36ad" />
            </View>
            <View style={styles.matchTextContainer}>
              <Text style={styles.matchTitle}>{t('job_detail.top_match')}</Text>
              <Text style={styles.matchSub}>{t('job_detail.match_sub')}</Text>
            </View>
            <View style={styles.matchBadge}>
              <Text style={styles.matchBadgeText}>95%</Text>
            </View>
          </LinearGradient>
        </View>

        <Text style={styles.engagementText}>
          {t('job_detail.posted')} {job.createdAt ? `2 ${t('job_detail.days_ago')}` : t('job_detail.recently')}  •  {((job.viewCount || 0) + 1248).toLocaleString()} {t('job_detail.applicants')}
        </Text>

        {/* Tabs */}
        <View style={styles.tabBar}>
          {[t('job_detail.job_details_tab')].map((tab) => (
            <TouchableOpacity key={tab} onPress={() => setActiveTab(tab)} style={styles.tabItem}>
              <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>{tab}</Text>
              {activeTab === tab && <View style={styles.tabIndicator} />}
            </TouchableOpacity>
          ))}
        </View>

        {/* Job Content */}
        <View style={styles.contentSection}>
          {/* Grid Details */}
          <View style={styles.gridContainer}>
            <View style={styles.gridItem}>
              <View style={styles.gridIcon}>
                <MaterialCommunityIcons name="briefcase-variant-outline" size={20} color="#bc36ad" />
              </View>
              <View>
                <Text style={styles.gridLabel}>{t('job_detail.job_type')}</Text>
                <Text style={styles.gridValue}>{job.type || "Full Time"}</Text>
              </View>
            </View>
            <View style={styles.gridItem}>
              <View style={styles.gridIcon}>
                <Ionicons name="location-outline" size={20} color="#bc36ad" />
              </View>
              <View>
                <Text style={styles.gridLabel}>{t('job_detail.location')}</Text>
                <Text style={styles.gridValue}>{job.location || "Bangalore, Karnataka"}</Text>
              </View>
            </View>
            {job.address ? (
              <View style={styles.gridItem}>
                <View style={styles.gridIcon}>
                  <Ionicons name="map-outline" size={20} color="#bc36ad" />
                </View>
                <View>
                  <Text style={styles.gridLabel}>Address</Text>
                  <Text style={styles.gridValue}>{job.address}</Text>
                </View>
              </View>
            ) : null}
            <View style={styles.gridItem}>
              <View style={styles.gridIcon}>
                <MaterialCommunityIcons name="account-group-outline" size={20} color="#bc36ad" />
              </View>
              <View>
                <Text style={styles.gridLabel}>{t('job_detail.experience')}</Text>
                <Text style={styles.gridValue}>{job.experience || "1-3 Years"}</Text>
              </View>
            </View>
            <View style={styles.gridItem}>
              <View style={styles.gridIcon}>
                <Ionicons name="calendar-outline" size={20} color="#bc36ad" />
              </View>
              <View>
                <Text style={styles.gridLabel}>{t('job_detail.date_posted')}</Text>
                <Text style={styles.gridValue}>
                  {job.createdAt ? formatDate(job.createdAt) : "Recently"}
                </Text>
              </View>
            </View>
            <View style={styles.gridItem}>
              <View style={styles.gridIcon}>
                <Ionicons name="wallet-outline" size={20} color="#bc36ad" />
              </View>
              <View>
                <Text style={styles.gridLabel}>{t('job_detail.salary')}</Text>
                <Text style={styles.gridValue}>{job.salary || "₹3 - 6 LPA"}</Text>
              </View>
            </View>
            <View style={styles.gridItem}>
              <View style={styles.gridIcon}>
                <Ionicons name="time-outline" size={20} color="#bc36ad" />
              </View>
              <View>
                <Text style={styles.gridLabel}>{t('job_detail.last_date')}</Text>
                <Text style={styles.gridValue}>
                  {job.lastDate ? (typeof job.lastDate === 'string' ? job.lastDate : formatDate(job.lastDate)) : "Not Specified"}
                </Text>
              </View>
            </View>
          </View>

          {job.jdImageUrl ? (
            <View style={styles.jdImageWrapper}>
              <Image
                source={{ uri: job.jdImageUrl }}
                style={styles.jdImageFull}
                resizeMode="contain"
                onLoad={() => {}}
                onError={() => {}}
              />
            </View>
          ) : (
            <>
              {job.description ? (
                <>
                  <Text style={styles.contentTitle}>{t('job_detail.job_overview')}</Text>
                  <Text style={styles.contentText}>{job.description}</Text>
                </>
              ) : null}

              {job.responsibilities ? (
                <>
                  <Text style={[styles.contentTitle, { marginTop: 24 }]}>{t('job_detail.key_responsibilities')}</Text>
                  {renderBullets(job.responsibilities)}
                </>
              ) : null}

              {job.requirements ? (
                <>
                  <Text style={[styles.contentTitle, { marginTop: 24 }]}>{t('job_detail.requirements')}</Text>
                  {renderBullets(job.requirements)}
                </>
              ) : null}
            </>
          )}

          {/* Bottom Company Card */}
          <View style={styles.bottomCompanyCard}>
            <View style={styles.bottomLogoContainer}>
              <MaterialCommunityIcons name="alpha-t-box" size={40} color="#bc36ad" />
            </View>
            <View style={styles.bottomCompanyInfo}>
              <View style={styles.titleRow}>
                <Text style={styles.bottomCompanyName}>{job.company || "Tech Solutions Pvt. Ltd."}</Text>
                <MaterialCommunityIcons name="check-decagram" size={14} color="#bc36ad" style={{ marginLeft: 4 }} />
              </View>
              <Text style={styles.bottomCompanyStats}>
                {job.source === 'User' || job.postedBy ? "Verified Employer" : "IT Services & Consulting  •  201-500 Employees"}
              </Text>
              {job.companyRating ? (
                <View style={styles.bottomRatingRow}>
                  <Ionicons name="star" size={12} color="#f59e0b" />
                  <Text style={styles.bottomRatingText}>{job.companyRating}</Text>
                  <Text style={styles.bottomReviewCount}>({job.reviewsCount || 0} reviews)</Text>
                </View>
              ) : null}
            </View>
            <TouchableOpacity style={styles.viewCompanyBtn}>
              <Text style={styles.viewCompanyText}>{t('job_detail.view_company')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
      {/* Footer */}
      <View style={[styles.footerContainer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.footerRow}>
          <TouchableOpacity style={[styles.contactBtn, styles.callHrBtn]} onPress={handleCall}>
            <Ionicons name="call-outline" size={18} color="#bc36ad" />
            <Text style={[styles.contactBtnText, styles.callHrBtnText]}>Call HR</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.contactBtn, styles.whatsappBtn]} onPress={handleApply}>
            <FontAwesome5 name="whatsapp" size={18} color="#fff" />
            <Text style={[styles.contactBtnText, styles.whatsappBtnText]}>WhatsApp</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity 
          style={[
            styles.resumeUploadBtn, 
            resumeUrl ? styles.resumeUploadedBtn : null,
            resumeUploading ? styles.resumeUploadingBtn : null
          ]} 
          onPress={handleUploadResume}
          disabled={resumeUploading}
        >
          {resumeUploading ? (
            <ActivityIndicator size="small" color="#bc36ad" />
          ) : resumeUrl ? (
            <>
              <Ionicons name="checkmark-circle" size={18} color="#10b981" />
              <Text style={styles.resumeUploadedBtnText}>Resume Uploaded</Text>
            </>
          ) : (
            <>
              <Ionicons name="cloud-upload-outline" size={18} color="#bc36ad" />
              <Text style={styles.resumeUploadBtnText}>Upload Resume (Image)</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  loaderContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scrollContent: { paddingBottom: 100 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  headerBtn: { marginLeft: 20 },
  topSection: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 10 },
  logoWrapper: {
    width: 80,
    height: 80,
    borderRadius: 20,
    backgroundColor: '#fff',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  logoContainer: { width: 60, height: 60, justifyContent: 'center', alignItems: 'center' },
  logoImage: { width: '100%', height: '100%', borderRadius: 12 },
  verifiedRow: { marginBottom: 8 },
  verifiedBadgeMini: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  verifiedTextMini: { color: '#10b981', fontSize: 11, fontWeight: '700', marginLeft: 4 },
  jobTitleMain: { fontSize: 24, fontWeight: '800', color: '#1e293b', textAlign: 'center' },
  companyNameRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  companyNameMain: { fontSize: 16, fontWeight: '600', color: '#475569' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  ratingValue: { fontSize: 14, fontWeight: '800', color: '#1e293b', marginLeft: 4 },
  reviewCount: { fontSize: 14, color: '#64748b', marginLeft: 4 },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginTop: 24,
    flexWrap: 'wrap',
  },
  infoItem: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  infoText: { fontSize: 13, fontWeight: '600', color: '#475569', marginLeft: 6 },
  matchBanner: { paddingHorizontal: 20, marginTop: 24 },
  matchGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#fdf4ff',
    borderWidth: 1,
    borderColor: '#fae8ff',
  },
  matchIconBg: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 1,
  },
  matchTextContainer: { flex: 1, marginLeft: 12 },
  matchTitle: { fontSize: 14, fontWeight: '800', color: '#bc36ad' },
  matchSub: { fontSize: 11, color: '#94a3b8', marginTop: 2, lineHeight: 14 },
  matchBadge: {
    backgroundColor: '#fff',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    elevation: 2,
  },
  matchBadgeText: { color: '#bc36ad', fontWeight: '800', fontSize: 13 },
  engagementText: { fontSize: 13, color: '#94a3b8', textAlign: 'left', marginLeft: 20, marginTop: 16, fontWeight: '500' },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    marginTop: 24,
    paddingHorizontal: 10,
  },
  tabItem: { paddingHorizontal: 15, paddingVertical: 12, alignItems: 'center' },
  tabText: { fontSize: 14, fontWeight: '700', color: '#94a3b8' },
  tabTextActive: { color: '#bc36ad' },
  tabIndicator: { position: 'absolute', bottom: 0, width: '100%', height: 3, backgroundColor: '#bc36ad', borderRadius: 2 },
  contentSection: { padding: 20 },
  contentTitle: { fontSize: 16, fontWeight: '800', color: '#1e293b', marginBottom: 12 },
  contentText: { fontSize: 14, lineHeight: 22, color: '#475569', fontWeight: '500' },
  bulletRow: { flexDirection: 'row', marginBottom: 10, paddingLeft: 4 },
  bulletDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#bc36ad', marginTop: 9, marginRight: 10 },
  bulletText: { flex: 1, fontSize: 14, lineHeight: 22, color: '#475569', fontWeight: '500' },
  jdImageWrapper: {
    width: '100%',
    backgroundColor: '#f8fafc',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    overflow: 'hidden',
    marginTop: 10,
  },
  jdImageFull: {
    width: '100%',
    height: 500, // Large height for long JD images
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 16,
  },
  gridItem: { width: '50%', flexDirection: 'row', alignItems: 'center', marginBottom: 24 },
  gridIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#fdf4ff',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  gridLabel: { fontSize: 12, color: '#94a3b8', fontWeight: '600' },
  gridValue: { fontSize: 13, fontWeight: '700', color: '#1e293b', marginTop: 2 },
  bottomCompanyCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  bottomLogoContainer: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  bottomCompanyInfo: { flex: 1 },
  bottomCompanyName: { fontSize: 14, fontWeight: '800', color: '#1e293b' },
  bottomCompanyStats: { fontSize: 11, color: '#94a3b8', marginTop: 2 },
  bottomRatingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  bottomRatingText: { fontSize: 12, fontWeight: '800', color: '#1e293b', marginLeft: 4 },
  bottomReviewCount: { fontSize: 11, color: '#94a3b8', marginLeft: 4 },
  viewCompanyBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#bc36ad',
  },
  viewCompanyText: { fontSize: 12, fontWeight: '800', color: '#bc36ad' },
  footerContainer: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
    backgroundColor: '#fff',
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    gap: 10,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 12,
  },
  resumeUploadBtn: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#bc36ad',
    borderStyle: 'dashed',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FDF4FF',
  },
  resumeUploadedBtn: {
    borderColor: '#10b981',
    borderStyle: 'solid',
    backgroundColor: '#ecfdf5',
  },
  resumeUploadingBtn: {
    borderColor: '#bc36ad',
    borderStyle: 'solid',
  },
  resumeUploadBtnText: {
    color: '#bc36ad',
    fontSize: 14,
    fontWeight: '800',
  },
  resumeUploadedBtnText: {
    color: '#10b981',
    fontSize: 14,
    fontWeight: '800',
  },
  contactBtn: { 
    flex: 0.5, 
    height: 44, 
    borderRadius: 12, 
    flexDirection: 'row', 
    justifyContent: 'center', 
    alignItems: 'center', 
    gap: 8,
  },
  callHrBtn: {
    backgroundColor: '#FDF4FF',
    borderWidth: 1.5,
    borderColor: '#fae8ff',
  },
  callHrBtnText: {
    color: '#bc36ad',
  },
  whatsappBtn: {
    backgroundColor: '#25D366',
  },
  whatsappBtnText: {
    color: '#fff',
  },
  contactBtnText: { 
    fontSize: 14, 
    fontWeight: '800', 
  },
});

export default JobDetailScreen;
