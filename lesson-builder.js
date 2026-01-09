document.addEventListener('DOMContentLoaded', () => {
  const lessonForm          = document.getElementById('lessonForm');
  const resultDiv           = document.getElementById('result');
  const loadingDiv          = document.getElementById('loading');
  const errorDiv            = document.getElementById('error');

  let lastAIText = '';  // Store last AI response
  let coursesList = [];
  
  // Helper function to make AI requests with retry logic
  async function makeAIRequest(prompt, maxRetries = 2) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const response = await fetch('/api/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt })
        });

        if (response.ok) {
          return await response.json();
        }

        const errorData = await response.json().catch(() => ({}));
        
        if (response.status === 503) {
          if (attempt < maxRetries) {
            // Show retry message
            const retryTime = errorData.retryAfter || 60;
            const retryMessage = `שירות ה-AI עמוס כרגע. ממתין ${Math.min(retryTime, 30)} שניות ומנסה שוב... (ניסיון ${attempt}/${maxRetries})`;
            
            if (errorDiv) {
              errorDiv.classList.add('visible');
              errorDiv.textContent = retryMessage;
            }
            
            // Wait before retry (max 30 seconds)
            await new Promise(resolve => setTimeout(resolve, Math.min(retryTime, 30) * 1000));
            continue;
          } else {
            throw new Error('שירות ה-AI עמוס כרגע. אנא נסה שוב בעוד כמה דקות.');
          }
        } else if (response.status === 429) {
          throw new Error('חרגת ממגבלת הבקשות. אנא המתן מעט ונסה שוב.');
        } else {
          throw new Error(errorData.error || 'שגיאה בשירות ה-AI');
        }
      } catch (error) {
        if (attempt === maxRetries) {
          throw error;
        }
        // For network errors, wait a bit before retry
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }
  }
  
  const postActions         = document.getElementById('postActions');
  const courseSelect        = document.getElementById('courseSelect');
  const lessonTitleInput    = document.getElementById('lessonTitle');
  const saveLessonBtn       = document.getElementById('saveLessonBtn');
  const downloadClientPdfBtn= document.getElementById('downloadClientPdfBtn');

  // Reusable function to load courses
  async function loadCourses(showDefaultOption = true) {
    console.log('� Loading courses...');
    if (!courseSelect) {
      console.log('❌ courseSelect element not found');
      return;
    }

    try {
      const currentUserRes = await fetch('/api/current-user');
      console.log('Current user response:', currentUserRes.status, currentUserRes.statusText);
      
      if (currentUserRes.ok) {
        const currentUser = await currentUserRes.json();
        console.log('Current user data:', currentUser);
        
        if (currentUser && currentUser.id) {
          console.log(`🎯 Fetching courses for teacher ID: ${currentUser.id}`);
          const cRes = await fetch(`/api/teacher-courses/${currentUser.id}`);
          console.log('Teacher courses response:', cRes.status, cRes.statusText);
          
          if (cRes.ok) {
            const courses = await cRes.json();
            console.log('Teacher courses data:', courses);
            
            if (courses.length > 0) {
              const courseOptions = courses.map(c => `<option value="${c.course_id}">${c.name}</option>`).join('');
              console.log('Generated course options:', courseOptions);
              const defaultOption = showDefaultOption ? '<option value="">בחר קורס...</option>' : '';
              courseSelect.innerHTML = `${defaultOption}${courseOptions}`;
              console.log('✅ Courses loaded successfully');
            } else {
              console.log('❌ No courses found for this teacher, showing all courses as fallback');
              // Fallback: show all courses
              const allCoursesRes = await fetch('/api/courses');
              if (allCoursesRes.ok) {
                const allCourses = await allCoursesRes.json();
                const fallbackOptions = allCourses.length > 0 
                  ? allCourses.map(c => `<option value="${c.id}">${c.course_name}</option>`).join('')
                  : '<option value="">אין קורסים במערכת</option>';
                const defaultOption = showDefaultOption ? '<option value="">בחר קורס...</option>' : '';
                courseSelect.innerHTML = `${defaultOption}${fallbackOptions}`;
                console.log('✅ Fallback courses loaded');
              } else {
                courseSelect.innerHTML = '<option value="">אין קורסים זמינים</option>';
              }
            }
          } else {
            const errorText = await cRes.text();
            console.error('Failed to load teacher courses:', errorText);
            courseSelect.innerHTML = '<option value="">שגיאה בטעינת קורסים</option>';
          }
        } else {
          console.log('❌ No current user ID found');
          courseSelect.innerHTML = '<option value="">משתמש לא מחובר</option>';
        }
      } else {
        if (currentUserRes.status === 401) {
            console.log('User session expired or not logged in');
            courseSelect.innerHTML = '<option value="">אנא התחבר למערכת...</option>';
            // Optional: Redirect to login or show a modal
            if (confirm('החיבור למערכת פג. האם ברצונך לעבור לדף ההתחברות?')) {
                window.location.href = '/login.html';
            }
            return;
        }
        const errorText = await currentUserRes.text();
        console.error('Failed to get current user:', errorText);
        courseSelect.innerHTML = '<option value="">שגיאה בזיהוי משתמש</option>';
      }
    } catch (error) {
      console.error('Error loading courses:', error);
      courseSelect.innerHTML = '<option value="">שגיאה בטעינת קורסים</option>';
    }
  }

  // Load courses on page load
  async function loadCoursesOnInit() {
    console.log('🚀 Loading courses on page initialization...');
    await loadCourses(true);
  }

  // Initialize courses when page loads
  loadCoursesOnInit();

  // Auto-open history modal if requested from teacher dashboard
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('openHistory') === 'true') {
    // Wait a bit for the page to fully load, then open the modal
    setTimeout(() => {
      const openHistoryBtn = document.getElementById('openHistoryBtn');
      if (openHistoryBtn) {
        openHistoryBtn.click();
      }
    }, 500);
  }

  // Enhanced save functions
  function showSaveOptionsModal(courseId, lessonPlan, title, existingLesson) {
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.style.cssText = `
      position: fixed; top: 0; left: 0; width: 100%; height: 100%; 
      background: rgba(0,0,0,0.5); display: flex; align-items: center; 
      justify-content: center; z-index: 10000;
    `;
    
    modal.innerHTML = `
      <div style="background: white; padding: 30px; border-radius: 15px; max-width: 500px; width: 90%; box-shadow: 0 10px 30px rgba(0,0,0,0.3);">
        <h3 style="margin: 0 0 20px 0; color: #2D3748; text-align: center;">⚠️ קיים כבר מערך שיעור בקורס זה</h3>
        
        <div style="background: #F7FAFC; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
          <p><strong>מערך קיים:</strong> ${existingLesson.title}</p>
          <p><strong>תאריך:</strong> ${new Date(existingLesson.lesson_date).toLocaleDateString('he-IL')}</p>
        </div>

        <div style="background: #E6FFFA; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
          <p><strong>מערך חדש:</strong> ${title}</p>
          <p><strong>תאריך:</strong> ${new Date().toLocaleDateString('he-IL')}</p>
        </div>

        <div style="margin-bottom: 25px;">
          <h4 style="margin-bottom: 15px; color: #2D3748;">🏷️ בחר תגיות קיימות מהמערכת:</h4>
          <div id="availableTagsContainer" style="max-height: 200px; overflow-y: auto; border: 1px solid #ddd; border-radius: 6px; padding: 10px; background: #f9f9f9;">
            <div style="text-align: center; color: #666;">טוען תגיות...</div>
          </div>
          <div style="margin-top: 10px;">
            <h5 style="margin-bottom: 10px; color: #2D3748;">תגיות נבחרות:</h5>
            <div id="selectedTagsDisplay" style="min-height: 40px; border: 1px solid #ddd; border-radius: 6px; padding: 10px; background: white;">
              <span style="color: #666;">לא נבחרו תגיות</span>
            </div>
          </div>
          <input type="hidden" id="lessonTags" />
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
          <button onclick="handleSaveOption('replace')" 
                  style="background: linear-gradient(135deg, #E53E3E, #FC8181); color: white; border: none; padding: 15px; border-radius: 8px; font-weight: 600; cursor: pointer;">
            🔄 החלף קיים
          </button>
          <button onclick="handleSaveOption('new')" 
                  style="background: linear-gradient(135deg, #48BB78, #68D391); color: white; border: none; padding: 15px; border-radius: 8px; font-weight: 600; cursor: pointer;">
            ➕ שמור כחדש
          </button>
        </div>
        
        <button onclick="cancelSaveDialog()" 
                style="background: #718096; color: white; border: none; padding: 12px 20px; border-radius: 8px; margin-top: 15px; width: 100%; cursor: pointer; font-weight: 600; transition: all 0.3s ease;" 
                onmouseover="this.style.background='#5a6268'" onmouseout="this.style.background='#718096'">
          ✖️ ביטול
        </button>
      </div>
    `;

    // Store data for the save handler
    window.tempSaveData = { courseId, lessonPlan, title };
    
    // Reset selected tags
    selectedTagsSet.clear();
    
    document.body.appendChild(modal);
    
    // Load available tags after modal is created
    window.loadAvailableTags();
  }

  window.cancelSaveDialog = function() {
    try {
      const modal = document.querySelector('.modal-backdrop');
      if (modal && modal.parentNode) {
        modal.style.animation = 'fadeOut 0.3s ease-out';
        setTimeout(() => {
          if (modal.parentNode) {
            modal.parentNode.removeChild(modal);
          }
        }, 300);
      }
      
      // Clear temp data
      window.tempSaveData = null;
      
      // Reset selected tags
      selectedTagsSet.clear();
      
      // Show brief cancellation message
      const notification = document.createElement('div');
      notification.style.cssText = `
        position: fixed; top: 20px; right: 20px; background: #718096;
        color: white; padding: 12px 20px; border-radius: 8px; z-index: 10000;
        font-weight: 600; animation: slideInRight 0.3s ease-out;
      `;
      notification.innerHTML = `<i class="fas fa-times" style="margin-left: 8px;"></i> פעולת השמירה בוטלה`;
      
      document.body.appendChild(notification);
      setTimeout(() => {
        if (notification.parentNode) {
          notification.style.animation = 'slideInRight 0.3s ease-out reverse';
          setTimeout(() => {
            if (notification.parentNode) {
              notification.parentNode.removeChild(notification);
            }
          }, 300);
        }
      }, 2000);
      
      console.log('Save dialog cancelled');
    } catch (error) {
      console.error('Error canceling dialog:', error);
      // Fallback - try direct removal
      const modal = document.querySelector('.modal-backdrop');
      if (modal && modal.parentNode) {
        modal.parentNode.removeChild(modal);
      }
    }
  };

  // Global save option handler
  window.handleSaveOption = async function(action) {
    console.log('handleSaveOption called with action:', action);
    
    if (!window.tempSaveData) {
      console.error('No tempSaveData found');
      alert('שגיאה: לא נמצאו נתוני השמירה');
      return;
    }
    
    const { courseId, lessonPlan, title } = window.tempSaveData;
    const tags = document.getElementById('lessonTags')?.value || '';
    
    console.log('Save data:', { courseId, lessonPlan: lessonPlan?.substring(0, 100), title, tags, action });
    
    // Remove modal - try multiple methods
    try {
      const modal = document.querySelector('.modal-backdrop');
      if (modal) {
        document.body.removeChild(modal);
        console.log('Modal removed successfully');
      } else {
        console.log('No modal found to remove');
      }
    } catch (e) {
      console.error('Error removing modal:', e);
    }
    
    // Clear temp data
    window.tempSaveData = null;
    
    await saveLesson(courseId, lessonPlan, title, action, tags);
  };

  // Enhanced save function
  async function saveLesson(courseId, lessonPlan, title, action, tags = '') {
    console.log('saveLesson called with:', { courseId, title, action, tags });
    
    try {
      // Show loading notification
      const loadingNotif = showLoadingNotification('שומר מערך שיעור...');
      
      const res = await fetch('/api/saveLesson', {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ 
          courseId, 
          lessonPlan, 
          title, 
          action,  // 'new' or 'replace'
          tags: tags.split(',').map(t => t.trim()).filter(Boolean)
        })
      });

      // Remove loading notification
      if (loadingNotif && loadingNotif.parentNode) {
        loadingNotif.parentNode.removeChild(loadingNotif);
      }

      if (!res.ok) {
        const err = await res.json();
        console.error('Server error:', err);
        throw new Error(err.error||'שגיאה בשמירה');
      }
      
      const result = await res.json();
      console.log('Save successful:', result);
      
      // Hide post actions if they exist
      const postActions = document.getElementById('postActions');
      if (postActions) {
        postActions.style.display = 'none';
      }
      
      // Show success notification with options
      showSuccessNotificationWithOptions(result.message || 'מערך השיעור נשמר בהצלחה!', action);
      
    } catch (err) {
      console.error('Save error:', err);
      showErrorNotification(`❌ שגיאה בשמירה: ${err.message}`);
    }
  }

  function showSuccessNotification(message) {
    const notification = document.createElement('div');
    notification.style.cssText = `
      position: fixed; top: 20px; right: 20px; background: linear-gradient(135deg, #48BB78, #68D391);
      color: white; padding: 15px 25px; border-radius: 12px; z-index: 10000;
      box-shadow: 0 8px 25px rgba(72, 187, 120, 0.3); font-weight: 600;
      animation: slideInRight 0.3s ease-out;
    `;
    notification.innerHTML = `
      <i class="fas fa-check-circle" style="margin-left: 8px;"></i>
      ${message}
    `;
    
    document.body.appendChild(notification);
    setTimeout(() => {
      notification.style.animation = 'slideInRight 0.3s ease-out reverse';
      setTimeout(() => notification.remove(), 300);
    }, 3000);
  }

  function showSuccessNotificationWithOptions(message, action) {
    const notification = document.createElement('div');
    notification.style.cssText = `
      position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
      background: white; padding: 25px; border-radius: 15px; z-index: 10001;
      box-shadow: 0 15px 35px rgba(0, 0, 0, 0.2); font-weight: 600;
      border: 3px solid #48BB78; min-width: 400px; text-align: center;
      animation: scaleIn 0.3s ease-out;
    `;
    
    const actionText = action === 'replace' ? 'עודכן' : 'נשמר';
    
    notification.innerHTML = `
      <div style="color: #48BB78; font-size: 24px; margin-bottom: 15px;">
        <i class="fas fa-check-circle"></i>
      </div>
      <h3 style="color: #2D3748; margin-bottom: 15px;">מערך השיעור ${actionText} בהצלחה!</h3>
      <p style="color: #718096; margin-bottom: 25px;">${message}</p>
      
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 15px;">
        <button onclick="goToHomePage()" style="
          background: linear-gradient(135deg, #4299e1, #63b3ed); color: white; 
          border: none; padding: 12px 20px; border-radius: 8px; font-weight: 600; 
          cursor: pointer; transition: all 0.3s ease;
        " onmouseover="this.style.transform='translateY(-2px)'" onmouseout="this.style.transform='translateY(0)'">
          🏠 חזרה לדף הבית
        </button>
        <button onclick="goToLessonHistory()" style="
          background: linear-gradient(135deg, #7C3AED, #A78BFA); color: white; 
          border: none; padding: 12px 20px; border-radius: 8px; font-weight: 600; 
          cursor: pointer; transition: all 0.3s ease;
        " onmouseover="this.style.transform='translateY(-2px)'" onmouseout="this.style.transform='translateY(0)'">
          📚 מערכי שיעור קודמים
        </button>
      </div>
      
      <button onclick="createNewLesson()" style="
        background: linear-gradient(135deg, #48BB78, #68D391); color: white; 
        border: none; padding: 12px 20px; border-radius: 8px; font-weight: 600; 
        cursor: pointer; width: 100%; margin-bottom: 10px; transition: all 0.3s ease;
      " onmouseover="this.style.transform='translateY(-2px)'" onmouseout="this.style.transform='translateY(0)'">
        ➕ צור מערך שיעור חדש
      </button>
      
      <button onclick="closeSuccessNotification()" style="
        background: #718096; color: white; border: none; padding: 8px 16px; 
        border-radius: 6px; cursor: pointer; font-size: 14px;
      ">
        סגור
      </button>
    `;
    
    // Add backdrop
    const backdrop = document.createElement('div');
    backdrop.style.cssText = `
      position: fixed; top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0, 0, 0, 0.5); z-index: 10000;
      animation: fadeIn 0.3s ease-out;
    `;
    
    // Add animations to head if not exist
    if (!document.querySelector('#successAnimations')) {
      const style = document.createElement('style');
      style.id = 'successAnimations';
      style.textContent = `
        @keyframes scaleIn {
          from { transform: translate(-50%, -50%) scale(0.8); opacity: 0; }
          to { transform: translate(-50%, -50%) scale(1); opacity: 1; }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes fadeOut {
          from { opacity: 1; }
          to { opacity: 0; }
        }
      `;
      document.head.appendChild(style);
    }
    
    document.body.appendChild(backdrop);
    document.body.appendChild(notification);
    
    // Store references for cleanup
    window.currentSuccessNotification = { notification, backdrop };
  }

  // Navigation functions after successful save
  window.goToHomePage = function() {
    closeSuccessNotification();
    setTimeout(() => {
      window.location.href = '/home.html';
    }, 300);
  };

  window.goToLessonHistory = function() {
    closeSuccessNotification();
    setTimeout(() => {
      // Open the history modal if we're still on the same page
      const historyBtn = document.getElementById('openHistoryBtn');
      if (historyBtn) {
        historyBtn.click();
      }
    }, 300);
  };

  window.createNewLesson = function() {
    closeSuccessNotification();
    setTimeout(() => {
      // Reset the form and scroll to top
      const form = document.getElementById('lessonForm');
      if (form) {
        form.reset();
      }
      
      // Clear any results
      const resultDiv = document.getElementById('result');
      if (resultDiv) {
        resultDiv.classList.remove('visible');
        resultDiv.innerHTML = '';
      }
      
      // Hide post actions
      const postActions = document.getElementById('postActions');
      if (postActions) {
        postActions.style.display = 'none';
      }
      
      // Scroll to top
      window.scrollTo({ top: 0, behavior: 'smooth' });
      
      // Focus on first input
      const firstInput = form ? form.querySelector('input') : null;
      if (firstInput) {
        setTimeout(() => firstInput.focus(), 500);
      }
    }, 300);
  };

  window.closeSuccessNotification = function() {
    if (window.currentSuccessNotification) {
      const { notification, backdrop } = window.currentSuccessNotification;
      
      if (notification && notification.parentNode) {
        notification.style.animation = 'scaleIn 0.3s ease-out reverse';
      }
      if (backdrop && backdrop.parentNode) {
        backdrop.style.animation = 'fadeIn 0.3s ease-out reverse';
      }
      
      setTimeout(() => {
        if (notification && notification.parentNode) {
          notification.parentNode.removeChild(notification);
        }
        if (backdrop && backdrop.parentNode) {
          backdrop.parentNode.removeChild(backdrop);
        }
        window.currentSuccessNotification = null;
      }, 300);
    }
  };

  // Tag management functions
  let selectedTagsSet = new Set();

  window.loadAvailableTags = async function() {
    const container = document.getElementById('availableTagsContainer');
    if (!container) {
      console.log('availableTagsContainer not found');
      return;
    }
    
    // Show loading state
    container.innerHTML = '<div style="text-align: center; color: #666;">טוען תגיות מהמערכת...</div>';
    
    try {
      const response = await fetch('/api/lesson-plans/recent-with-tags?limit=200');
      if (!response.ok) throw new Error('שגיאה בטעינת תגיות');
      
      const data = await response.json();
      const tags = new Set();
      
      // Extract tags from all lesson data
      (data.groups || []).forEach(group => {
        if (group.tag && group.tag !== 'ללא תגית' && group.tag !== 'הכל') {
          tags.add(group.tag);
        }
      });

      // Also get tags from individual items
      const allItems = [];
      (data.groups || []).forEach(g => {
        if (g.items) allItems.push(...g.items);
      });
      
      allItems.forEach(item => {
        if (item.tags) {
          item.tags.split(',').forEach(tag => {
            const cleanTag = tag.trim();
            if (cleanTag && cleanTag !== 'ללא תגית') {
              tags.add(cleanTag);
            }
          });
        }
      });

      displayAvailableTags(Array.from(tags).sort());
    } catch (error) {
      console.error('Error loading tags:', error);
      const container = document.getElementById('availableTagsContainer');
      if (container) {
        container.innerHTML = `
          <div style="color: #e53e3e; text-align: center; margin-bottom: 10px;">
            <i class="fas fa-exclamation-triangle"></i> שגיאה בטעינת תגיות מהשרת
          </div>
          <div style="text-align: center;">
            <button onclick="switchToManualTagInput()" style="
              background: #4299e1; color: white; border: none; padding: 8px 16px; 
              border-radius: 6px; cursor: pointer; font-size: 12px;
            ">הוסף תגיות באופן ידני</button>
          </div>
        `;
      }
    }
  }

  function displayAvailableTags(tags) {
    const container = document.getElementById('availableTagsContainer');
    if (!container) return;

    if (tags.length === 0) {
      container.innerHTML = `
        <div style="text-align: center; color: #666; margin-bottom: 10px;">אין תגיות זמינות במערכת</div>
        <div style="text-align: center;">
          <button onclick="switchToManualTagInput()" style="
            background: #4299e1; color: white; border: none; padding: 8px 16px; 
            border-radius: 6px; cursor: pointer; font-size: 12px;
          ">הוסף תגיות באופן ידני</button>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div style="margin-bottom: 10px;">
        ${tags.map(tag => `
          <span onclick="toggleTag('${tag}')" style="
            display: inline-block; margin: 3px; padding: 6px 12px; 
            background: #e2e8f0; color: #2d3748; border-radius: 15px; 
            cursor: pointer; font-size: 13px; border: 1px solid transparent;
            transition: all 0.2s ease;
          " onmouseover="this.style.background='#cbd5e0'" onmouseout="this.style.background='#e2e8f0'">
            ${tag}
          </span>
        `).join('')}
      </div>
      <div style="text-align: center; border-top: 1px solid #e2e8f0; padding-top: 10px;">
        <button onclick="switchToManualTagInput()" style="
          background: #718096; color: white; border: none; padding: 6px 12px; 
          border-radius: 6px; cursor: pointer; font-size: 11px;
        ">או הוסף תגיות באופן ידני</button>
      </div>
    `;
  }

  window.switchToManualTagInput = function() {
    const container = document.getElementById('availableTagsContainer');
    if (!container) return;

    container.innerHTML = `
      <input type="text" id="manualTagInput" placeholder="הכנס תגיות מופרדות בפסיקים..." style="
        width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 6px; 
        font-size: 14px; direction: rtl;
      ">
      <div style="text-align: center; margin-top: 10px;">
        <button onclick="addManualTags()" style="
          background: #48bb78; color: white; border: none; padding: 8px 16px; 
          border-radius: 6px; cursor: pointer; font-size: 12px; margin-left: 5px;
        ">הוסף תגיות</button>
        <button onclick="loadAvailableTags()" style="
          background: #4299e1; color: white; border: none; padding: 8px 16px; 
          border-radius: 6px; cursor: pointer; font-size: 12px;
        ">חזור לתגיות המערכת</button>
      </div>
    `;

    // Focus on input
    setTimeout(() => {
      const input = document.getElementById('manualTagInput');
      if (input) input.focus();
    }, 100);
  };

  window.addManualTags = function() {
    const input = document.getElementById('manualTagInput');
    if (!input) return;

    const tagsText = input.value.trim();
    if (!tagsText) return;

    const newTags = tagsText.split(',').map(tag => tag.trim()).filter(Boolean);
    newTags.forEach(tag => selectedTagsSet.add(tag));
    
    updateSelectedTagsDisplay();
    input.value = '';
    
    // Show success message
    const notification = document.createElement('div');
    notification.style.cssText = `
      position: fixed; bottom: 20px; right: 20px; background: #48bb78;
      color: white; padding: 10px 15px; border-radius: 8px; z-index: 10001;
      font-size: 12px; box-shadow: 0 4px 12px rgba(72,187,120,0.3);
    `;
    notification.textContent = `נוספו ${newTags.length} תגיות`;
    document.body.appendChild(notification);
    
    setTimeout(() => notification.remove(), 2000);
  };

  window.toggleTag = function(tag) {
    if (selectedTagsSet.has(tag)) {
      selectedTagsSet.delete(tag);
    } else {
      selectedTagsSet.add(tag);
    }
    updateSelectedTagsDisplay();
  };

  function updateSelectedTagsDisplay() {
    const display = document.getElementById('selectedTagsDisplay');
    const hiddenInput = document.getElementById('lessonTags');
    
    if (!display || !hiddenInput) return;

    if (selectedTagsSet.size === 0) {
      display.innerHTML = '<span style="color: #666;">לא נבחרו תגיות</span>';
      hiddenInput.value = '';
    } else {
      const tagsArray = Array.from(selectedTagsSet);
      display.innerHTML = tagsArray.map(tag => `
        <span style="
          display: inline-block; margin: 2px; padding: 4px 8px; 
          background: #48bb78; color: white; border-radius: 12px; 
          font-size: 12px; cursor: pointer;
        " onclick="toggleTag('${tag}')">
          ${tag} ✕
        </span>
      `).join('');
      hiddenInput.value = tagsArray.join(', ');
    }

    // Update available tags display to show selected state
    const availableContainer = document.getElementById('availableTagsContainer');
    if (availableContainer) {
      availableContainer.querySelectorAll('span').forEach(span => {
        const tagText = span.textContent.trim();
        if (selectedTagsSet.has(tagText)) {
          span.style.background = '#48bb78';
          span.style.color = 'white';
          span.style.borderColor = '#38a169';
        } else {
          span.style.background = '#e2e8f0';
          span.style.color = '#2d3748';
          span.style.borderColor = 'transparent';
        }
      });
    }
  }

  // Function to create and show edit section
  function createEditSection() {
    const editDiv = document.createElement('div');
    editDiv.id = 'editSection';
    editDiv.style.marginTop = '30px';
    editDiv.innerHTML = `
      <textarea id="editInput" rows="3" style="width:100%;margin-bottom:10px;" 
        placeholder="כתוב כאן מה תרצה לשנות או על מה להתמקד במערך השיעור..."></textarea>
      <button id="editBtn" type="button" style="background:linear-gradient(45deg, var(--primary-color), #66BB6A);color:var(--text-light);font-weight:700;padding:16px 30px;border:none;border-radius:12px;cursor:pointer;font-size:1.3em;box-shadow:0 6px 15px rgba(76,175,80,0.3);transition:background-color 0.3s,transform 0.2s,box-shadow 0.3s;">
        בקש עדכון מה-AI
      </button>
    `;
    
    // Insert before postActions
    resultDiv.parentNode.insertBefore(editDiv, postActions);

    // Add edit button click handler
    document.getElementById('editBtn').onclick = async () => {
      const userEdit = document.getElementById('editInput').value.trim();
      if (!userEdit) return alert('נא לכתוב מה תרצה לשנות או להדגיש.');
      
      loadingDiv.classList.add('visible');
      errorDiv.classList.remove('visible');

      const editPrompt = `
        מערך השיעור הנוכחי הוא:
        ${lastAIText}
        
        אנא עדכן את מערך השיעור בהתאם לבקשה הבאה:
        ${userEdit}
        
        יש לשמור על מבנה ברור ומסודר של מערך השיעור.
      `;

      try {
        const { text } = await makeAIRequest(editPrompt);
        loadingDiv.classList.remove('visible');
        
        lastAIText = text; // Update stored response
        resultDiv.innerHTML = `<h2>מערך שיעור (לאחר עדכון):</h2><p>${text.replace(/\n/g,'<br>')}</p>`;
        resultDiv.classList.add('visible');
        document.getElementById('editInput').value = ''; // Clear input
      } catch (err) {
        loadingDiv.classList.remove('visible');
        errorDiv.classList.add('visible');
        errorDiv.textContent = `אירעה שגיאה: ${err.message}`;
      }
    };
  }

  // 1) Generate AI plan
  lessonForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    // reset
    resultDiv.classList.remove('visible');
    errorDiv.classList.remove('visible');
    loadingDiv.classList.add('visible');
    resultDiv.innerHTML = '';
    postActions.style.display = 'none';

    // gather form data
    const data = Object.fromEntries(new FormData(lessonForm).entries());

    // prompt
    const promptText = `
      צור מערך שיעור בנושא: ${data.topic||'כללי'}
      לקבוצת גיל: ${data.age||'לא צוין'}
      משך השיעור: ${data.duration||'לא צוין'} דקות.
      מטרת השיעור: ${data.objective||'העברת ידע בסיסי.'}
      רמת קושי: ${data.difficulty||'בינונית'}.
      סגנון הוראה מועדף: ${data.style||'אינטראקטיבי'}.
      כלול: ${data.include||'מבוא, פעילות וסיכום.'}
      התמקד ב: ${data.focus||'היבטים מרכזיים.'}
      תוספות/הערות: ${data.notes||'אין.'}
    `;
    try {
      const { text } = await makeAIRequest(promptText);
      loadingDiv.classList.remove('visible');
      
      lastAIText = text; // Store the response
      resultDiv.innerHTML = `<h2>מערך שיעור מוצע:</h2><p>${text.replace(/\n/g,'<br>')}</p>`;
      resultDiv.classList.add('visible');

      // Remove any existing edit section
      const existingEditDiv = document.getElementById('editSection');
      if (existingEditDiv) existingEditDiv.remove();

      // Reload courses (in case they changed)
      await loadCourses(false);
      postActions.style.display = 'block';
      
      // Create edit section only after successful response
      createEditSection();

    } catch (err) {
      loadingDiv.classList.remove('visible');
      errorDiv.classList.add('visible');
      errorDiv.textContent = `אירעה שגיאה: ${err.message}`;
    }
  });

  // 2) Enhanced Save to server with save options
  saveLessonBtn.addEventListener('click', async () => {
    const courseId = parseInt(courseSelect.value, 10);
    const lessonPlan = resultDiv.innerText.trim();
    const title = document.getElementById('lessonTitle')?.value || `מערך שיעור ${new Date().toLocaleDateString('he-IL')}`;

    if (!courseId) return alert('אנא בחר/י קורס לפני השמירה.');

    // Check if a lesson already exists for this course
    try {
      const checkRes = await fetch(`/api/check-existing-lesson/${courseId}`);
      if (checkRes.ok) {
        const existing = await checkRes.json();
        if (existing.exists) {
          // Show enhanced save dialog
          showSaveOptionsModal(courseId, lessonPlan, title, existing);
          return;
        }
      }
    } catch (err) {
      console.log('Could not check existing lesson, proceeding with save');
    }

    // No existing lesson, save directly
    await saveLesson(courseId, lessonPlan, title, 'new');
  });

  // 3) Download client-side PDF
  downloadClientPdfBtn.addEventListener('click', async () => {
    // Create a temporary container with the full content
    const tempDiv = document.createElement('div');
    tempDiv.style.cssText = `
      position: absolute;
      top: -9999px;
      left: -9999px;
      width: 800px;
      background: white;
      padding: 40px;
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      line-height: 1.6;
      color: #333;
      box-sizing: border-box;
    `;
    
    // Copy the content with proper formatting
    tempDiv.innerHTML = `
      <div style="text-align: center; margin-bottom: 30px;">
        <h1 style="color: #2D3748; margin: 0; font-size: 28px;">${lessonTitleInput?.value || 'מערך שיעור'}</h1>
        <p style="color: #718096; margin: 10px 0 0 0; font-size: 16px;">${new Date().toLocaleDateString('he-IL')}</p>
      </div>
      <div style="font-size: 16px; line-height: 1.8;">
        ${lastAIText.replace(/\n/g, '<br>')}
      </div>
    `;
    
    document.body.appendChild(tempDiv);
    
    try {
      const canvas = await html2canvas(tempDiv, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        allowTaint: false,
        width: 800,
        height: tempDiv.scrollHeight,
        scrollX: 0,
        scrollY: 0
      });

      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 40;
      const contentW = pageW - margin * 2;
      const contentH = pageH - margin * 2;
      
      // Calculate the scaling to fit the content properly
      const scaleX = contentW / canvas.width;
      const scaleY = contentH / canvas.height;
      const scale = Math.min(scaleX, scaleY);
      
      const scaledW = canvas.width * scale;
      const scaledH = canvas.height * scale;
      
      // If content is too tall for one page, split it
      if (scaledH > contentH) {
        const pageContentH = contentH / scale;
        let y = 0;
        let pageNum = 0;
        
        while (y < canvas.height) {
          if (pageNum > 0) pdf.addPage();
          
          const sliceH = Math.min(pageContentH, canvas.height - y);
          const slice = document.createElement('canvas');
          slice.width = canvas.width;
          slice.height = sliceH;
          slice.getContext('2d').drawImage(canvas, 0, y, canvas.width, sliceH, 0, 0, canvas.width, sliceH);
          
          const img = slice.toDataURL('image/png');
          pdf.addImage(img, 'PNG', margin, margin, scaledW, sliceH * scale);
          
          y += sliceH;
          pageNum++;
        }
      } else {
        // Content fits on one page
        const img = canvas.toDataURL('image/png');
        const x = margin + (contentW - scaledW) / 2; // Center horizontally
        pdf.addImage(img, 'PNG', x, margin, scaledW, scaledH);
      }

      const title = lessonTitleInput?.value || 'lesson-plan';
      const timestamp = new Date().toISOString().slice(0, 10);
      pdf.save(`${title}_${timestamp}.pdf`);
      
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('שגיאה ביצירת PDF');
    } finally {
      // Clean up
      document.body.removeChild(tempDiv);
    }
  });

  // Move getFull function to global scope so modal functions can access it
  async function getFull(lesson_id) {
    try {
      console.log('Fetching lesson with ID:', lesson_id);
      const q = new URLSearchParams({ lesson_id });
      const url = `/api/lesson-plans?${q.toString()}`;
      console.log('Fetching URL:', url);
      
      const res = await fetch(url);
      console.log('Response status:', res.status, res.statusText);
      
      if (!res.ok) {
        const errorText = await res.text();
        console.error('Server error:', errorText);
        throw new Error(`Server error: ${res.status} ${res.statusText}`);
      }
      
      const data = await res.json();
      console.log('Received data:', data);
      return data;
    } catch (e) {
      console.error('Error in getFull:', e);
      return null;
    }
  }

  (() => {
    const historyState = {
      groups: {},
      allTags: [],
      selectedTag: null,
      filterText: '',
      itemFilter: ''
    };

    const el = (id) => document.getElementById(id);
    const historyModal = () => el('historyModal');
    const openBtn = () => el('openHistoryBtn');
    const grid = () => el('historyGrid');
    const tagList = () => el('tagList');
    const selectedTagLabel = () => el('selectedTagLabel');

    function setModal(open) {
      const m = historyModal(); if (!m) return;
      if (open) { m.classList.add('active'); m.setAttribute('aria-hidden', 'false'); }
      else { m.classList.remove('active'); m.setAttribute('aria-hidden', 'true'); }
    }

    async function fetchGroups() {
      try {
        console.log('🔍 Fetching lesson groups...');
        const res = await fetch('/api/lesson-plans/recent-with-tags');
        console.log('📡 API response status:', res.status);
        
        if (!res.ok) throw new Error('Failed to load history');
        
        const data = await res.json();
        console.log('📋 Raw API data:', data);
        
        const groups = {};
        const tags = new Set();
        
        // Add "הכל" (All) group with all items
        const allItems = [];
        (data.groups || []).forEach(g => {
          allItems.push(...(g.items || []));
        });
        
        // Remove duplicates based on lesson_id
        const uniqueItems = allItems.filter((item, index, self) => 
          index === self.findIndex(i => i.lesson_id === item.lesson_id)
        );
        
        groups['הכל'] = uniqueItems;
        tags.add('הכל');
        
        // Add individual tag groups
        (data.groups || []).forEach(g => {
          console.log('🏷️ Processing group:', g.tag, 'with', g.items?.length || 0, 'items');
          if (g.tag && g.tag !== 'ללא תגית') {
            groups[g.tag || 'ללא תגית'] = g.items || [];
            tags.add(g.tag || 'ללא תגית');
          }
        });
        
        // Add "ללא תגית" if exists
        const noTagGroup = (data.groups || []).find(g => g.tag === 'ללא תגית');
        if (noTagGroup && noTagGroup.items && noTagGroup.items.length > 0) {
          groups['ללא תגית'] = noTagGroup.items;
          tags.add('ללא תגית');
        }
        
        historyState.groups = groups;
        historyState.allTags = Array.from(tags).sort((a,b) => {
          // Always put "הכל" first
          if (a === 'הכל') return -1;
          if (b === 'הכל') return 1;
          return a.localeCompare(b);
        });
        console.log('🎯 Processed tags:', historyState.allTags);
        console.log('📊 Processed groups:', historyState.groups);
        
        if (!historyState.selectedTag && historyState.allTags.length) {
          historyState.selectedTag = 'הכל'; // Default to "All"
          console.log('🎯 Selected default tag:', historyState.selectedTag);
        }
        
        renderTags();
        renderGrid();
      } catch (e) {
        console.error('❌ Error fetching groups:', e);
      }
    }

    function renderTags() {
      const tl = tagList(); if (!tl) return;
      const q = (el('tagSearch')?.value || '').toLowerCase();
      tl.innerHTML = '';
      
      const filteredTags = historyState.allTags.filter(t => t.toLowerCase().includes(q));
      
      // Create tag chips with enhanced styling
      filteredTags.forEach(tag => {
        const chip = document.createElement('div');
        const isActive = tag === historyState.selectedTag;
        const isAllTag = tag === 'הכל';
        const itemCount = (historyState.groups[tag] || []).length;
        
        chip.className = `tag-chip ${isActive ? 'active' : ''}`;
        
        // Enhanced styling for different tag types
        let chipStyle = `
          display: inline-flex; align-items: center; justify-content: space-between;
          padding: 8px 12px; margin: 4px; border-radius: 20px; cursor: pointer;
          transition: all 0.2s ease; font-size: 13px; font-weight: 500;
          border: 2px solid transparent; min-width: 60px;
        `;
        
        if (isAllTag) {
          chipStyle += isActive 
            ? `background: linear-gradient(135deg, #4299e1, #63b3ed); color: white; border-color: #3182ce; box-shadow: 0 4px 12px rgba(66, 153, 225, 0.3);`
            : `background: #EBF8FF; color: #3182ce; border-color: #bee3f8;`;
        } else if (isActive) {
          chipStyle += `background: linear-gradient(135deg, #48bb78, #68d391); color: white; border-color: #38a169; box-shadow: 0 4px 12px rgba(72, 187, 120, 0.3);`;
        } else {
          chipStyle += `background: #f7fafc; color: #4a5568; border-color: #e2e8f0;`;
        }
        
        chip.style.cssText = chipStyle;
        
        // Add hover effect
        chip.addEventListener('mouseenter', function() {
          if (!isActive) {
            if (isAllTag) {
              this.style.background = '#bee3f8';
              this.style.borderColor = '#90cdf4';
            } else {
              this.style.background = '#edf2f7';
              this.style.borderColor = '#cbd5e0';
            }
            this.style.transform = 'translateY(-1px)';
            this.style.boxShadow = '0 4px 8px rgba(0,0,0,0.1)';
          }
        });
        
        chip.addEventListener('mouseleave', function() {
          if (!isActive) {
            if (isAllTag) {
              this.style.background = '#EBF8FF';
              this.style.borderColor = '#bee3f8';
            } else {
              this.style.background = '#f7fafc';
              this.style.borderColor = '#e2e8f0';
            }
            this.style.transform = 'translateY(0)';
            this.style.boxShadow = 'none';
          }
        });
        
        // Tag content with icon and count
        const tagContent = document.createElement('span');
        tagContent.style.cssText = 'display: flex; align-items: center; gap: 6px;';
        
        // Add appropriate icon
        const icon = document.createElement('i');
        icon.className = isAllTag ? 'fas fa-list' : getTagIcon(tag);
        icon.style.fontSize = '12px';
        
        const tagName = document.createElement('span');
        tagName.textContent = getTagDisplayName(tag);
        
        const count = document.createElement('span');
        count.textContent = `(${itemCount})`;
        count.style.cssText = `
          font-size: 11px; opacity: 0.8; margin-right: 4px;
          background: ${isActive ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.1)'};
          padding: 2px 6px; border-radius: 10px;
        `;
        
        tagContent.appendChild(icon);
        tagContent.appendChild(tagName);
        
        chip.appendChild(tagContent);
        chip.appendChild(count);
        
        chip.onclick = () => { 
          historyState.selectedTag = tag; 
          renderTags(); 
          renderGrid(); 
        };
        
        tl.appendChild(chip);
      });
      
      if (selectedTagLabel()) selectedTagLabel().textContent = historyState.selectedTag || '';
    }
    
    // Helper function to get appropriate icon for tags
    function getTagIcon(tag) {
      const iconMap = {
        'הכל': 'fas fa-list',
        'ללא תגית': 'fas fa-tag',
        'creative': 'fas fa-palette',
        'artistic': 'fas fa-paint-brush',
        'visual': 'fas fa-eye',
        'studio': 'fas fa-home',
        'conventional': 'fas fa-briefcase',
        'data': 'fas fa-chart-bar',
        'office': 'fas fa-building',
        'planning': 'fas fa-calendar-alt',
        'math': 'fas fa-calculator',
        'science': 'fas fa-flask',
        'technology': 'fas fa-laptop',
        'writing': 'fas fa-pen',
        'social': 'fas fa-users',
        'logic': 'fas fa-brain',
        'engineering': 'fas fa-cogs'
      };
      return iconMap[tag] || 'fas fa-tag';
    }
    
    // Helper function to get user-friendly display names
    function getTagDisplayName(tag) {
      const displayMap = {
        'הכל': 'הכל',
        'ללא תגית': 'ללא תגית',
        'creative': 'יצירתיות',
        'artistic': 'אמנותי',
        'visual': 'ויזואלי',
        'studio': 'סטודיו',
        'conventional': 'מסורתי',
        'data': 'נתונים',
        'office': 'משרדי',
        'planning': 'תכנון',
        'math': 'מתמטיקה',
        'science': 'מדעים',
        'technology': 'טכנולוגיה',
        'writing': 'כתיבה',
        'social': 'חברתי',
        'logic': 'לוגיקה',
        'engineering': 'הנדסה'
      };
      return displayMap[tag] || tag;
    }

    function renderGrid() {
      const g = grid(); if (!g) return;
      const items = historyState.groups[historyState.selectedTag] || [];
      console.log('🎯 Rendering grid for tag:', historyState.selectedTag);
      console.log('📋 Items for selected tag:', items);
      
      const f = (el('itemSearch')?.value || '').toLowerCase();
      const filtered = items.filter(x =>
        (x.course_name || '').toLowerCase().includes(f) ||
        (x.lesson_date || '').toLowerCase().includes(f) ||
        (x.preview || '').toLowerCase().includes(f)
      );

      console.log('🔍 Filtered items:', filtered);
      
      g.innerHTML = '';
      if (!filtered.length) {
        const empty = document.createElement('div');
        empty.textContent = 'אין פריטים תואמים';
        empty.style.color = '#64748B';
        g.appendChild(empty);
        console.log('❌ No items to display');
        return;
      }

      console.log('✅ Displaying', filtered.length, 'items');
      filtered.forEach(item => {
        console.log('🔨 Creating card for:', item.title, item.course_name);
        const card = document.createElement('div');
        card.className = 'history-card';

        const title = document.createElement('div');
        title.className = 'history-title';
        title.textContent = item.course_name || 'ללא שם קורס';

        const meta = document.createElement('div');
        meta.className = 'history-meta';
        meta.textContent = new Date(item.lesson_date).toLocaleDateString('he-IL');

        const prev = document.createElement('div');
        prev.style.whiteSpace = 'pre-line';
        prev.style.maxHeight = '120px';
        prev.style.overflow = 'hidden';
        prev.style.maskImage = 'linear-gradient(180deg, #000 70%, transparent)';
        prev.textContent = item.preview || '';

        const actions = document.createElement('div');
        actions.className = 'history-actions';

        const useBtn = document.createElement('button');
        useBtn.className = 'btn';
        useBtn.style.background = '#0EA5E9';
        useBtn.style.color = '#fff';
        useBtn.textContent = 'השתמש כתבנית';
        useBtn.onclick = () => openTemplateModal(item.lesson_id);

        const viewBtn = document.createElement('button');
        viewBtn.className = 'btn';
        viewBtn.textContent = 'תצוגה מלאה';
        viewBtn.onclick = () => openFullViewModal(item.lesson_id);

        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'btn';
        deleteBtn.style.background = '#E53E3E';
        deleteBtn.style.color = '#fff';
        deleteBtn.textContent = 'מחק';
        deleteBtn.onclick = () => confirmDeleteLesson(item.lesson_id, item.title || 'מערך ללא שם');

        actions.appendChild(useBtn);
        actions.appendChild(viewBtn);
        actions.appendChild(deleteBtn);

        card.appendChild(title);
        card.appendChild(meta);
        card.appendChild(prev);
        card.appendChild(actions);

        g.appendChild(card);
      });
    }

    function attachEvents() {
      const btn = openBtn(); if (btn) btn.addEventListener('click', () => { setModal(true); if (!historyState.allTags.length) fetchGroups(); });
      const close = document.getElementById('closeHistory'); if (close) close.addEventListener('click', ()=> setModal(false));
      const m = historyModal(); if (m) m.addEventListener('click', (e)=>{ if (e.target === m) setModal(false); });
      const ts = document.getElementById('tagSearch'); if (ts) ts.addEventListener('input', renderTags);
      const is = document.getElementById('itemSearch'); if (is) is.addEventListener('input', renderGrid);
    }

    // init after DOM ready
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attachEvents);
    else attachEvents();
  })();

  // Modal functions for template and full view
  window.openTemplateModal = async function(lessonId) {
    try {
      console.log('Opening template modal for lesson ID:', lessonId);
      const lesson = await getFull(lessonId);
      console.log('Received lesson data:', lesson);
      
      if (!lesson || !lesson.lesson_content) {
        console.error('No lesson content found:', lesson);
        alert('לא נמצא תוכן למערך השיעור');
        return;
      }

      const modal = document.getElementById('templateModal');
      const content = document.getElementById('templateContent');
      
      if (!modal || !content) {
        console.error('Modal elements not found');
        alert('שגיאה בממשק המשתמש');
        return;
      }
      
      content.innerHTML = `<pre style="white-space: pre-wrap; font-family: inherit; margin: 0; direction: rtl;">${lesson.lesson_content}</pre>`;
      modal.classList.add('active');

      // Handle use as template button with more robust error checking
      const useBtn = document.getElementById('useAsTemplateBtn');
      console.log('useAsTemplateBtn element:', useBtn);
      
      if (useBtn) {
        // Remove any existing event listeners
        const newBtn = useBtn.cloneNode(true);
        useBtn.parentNode.replaceChild(newBtn, useBtn);
        
        console.log('Setting up click handler for useAsTemplateBtn');
        
        // Add new event listener
        newBtn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          console.log('Use as template button clicked - starting process');
          
          try {
            console.log('Lesson content length:', lesson.lesson_content?.length || 'undefined');
            if (!lesson.lesson_content) {
              throw new Error('אין תוכן למערך השיעור');
            }
            
            console.log('Calling useAsTemplate function');
            useAsTemplate(lesson.lesson_content);
            
            console.log('Closing template modal');
            closeTemplateModal();
            
            console.log('Showing success notification');
            showSuccessNotification('התבנית נטענה בהצלחה!');
            
          } catch (error) {
            console.error('Error in template button handler:', error);
            alert('שגיאה בשימוש בתבנית: ' + error.message);
          }
        };
        
        // Also add event listener for better compatibility
        newBtn.addEventListener('click', (e) => {
          console.log('Event listener click detected');
        });
        
      } else {
        console.error('useAsTemplateBtn not found in DOM');
        // Try to find button by class
        const btnByClass = modal.querySelector('.btn-primary');
        console.log('Found btn-primary:', btnByClass);
      }

    } catch (error) {
      console.error('Error loading template:', error);
      alert('שגיאה בטעינת התבנית: ' + error.message);
    }
  };

  window.closeTemplateModal = function() {
    const modal = document.getElementById('templateModal');
    if (modal) modal.classList.remove('active');
  };

  window.openFullViewModal = async function(lessonId) {
    try {
      console.log('Opening full view modal for lesson ID:', lessonId);
      const lesson = await getFull(lessonId);
      console.log('Received lesson data:', lesson);
      
      if (!lesson || !lesson.lesson_content) {
        console.error('No lesson content found:', lesson);
        alert('לא נמצא תוכן למערך השיעור');
        return;
      }

      const modal = document.getElementById('fullViewModal');
      const content = document.getElementById('fullViewContent');
      
      if (!modal || !content) {
        console.error('Modal elements not found');
        alert('שגיאה בממשק המשתמש');
        return;
      }
      
      content.textContent = lesson.lesson_content;
      modal.classList.add('active');

      // Store current lesson for actions
      window.currentViewedLesson = { id: lessonId, ...lesson };

      // Handle PDF export
      document.getElementById('exportPdfBtn').onclick = () => exportLessonPdf(lesson);

      // Handle edit
      document.getElementById('editLessonBtn').onclick = () => {
        closeFullViewModal();
        openEditLessonModal(lessonId, lesson);
      };

      // Handle delete
      document.getElementById('deleteLessonBtn').onclick = () => {
        closeFullViewModal();
        confirmDeleteLesson(lessonId, lesson.title || 'מערך ללא שם');
      };

    } catch (error) {
      console.error('Error loading full view:', error);
      alert('שגיאה בטעינת התצוגה המלאה: ' + error.message);
    }
  };

  window.closeFullViewModal = function() {
    const modal = document.getElementById('fullViewModal');
    if (modal) modal.classList.remove('active');
  };

  window.openEditLessonModal = function(lessonId, lesson) {
    const modal = document.getElementById('editLessonModal');
    const titleInput = document.getElementById('editLessonTitle');
    const contentInput = document.getElementById('editLessonContent');
    
    titleInput.value = lesson.title || '';
    contentInput.value = lesson.lesson_content || '';
    modal.classList.add('active');

    // Handle save
    document.getElementById('saveEditedLessonBtn').onclick = async () => {
      try {
        const newTitle = titleInput.value.trim();
        const newContent = contentInput.value.trim();
        
        if (!newContent) {
          alert('תוכן השיעור לא יכול להיות ריק');
          return;
        }

        const response = await fetch('/api/lesson-plans', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lesson_id: lessonId,
            lesson_content: newContent,
            title: newTitle
          })
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error || 'שגיאה בשמירה');
        }

        alert('✅ מערך השיעור עודכן בהצלחה!');
        closeEditLessonModal();
        
        // Refresh history if it's open
        if (document.getElementById('historyModal').classList.contains('active')) {
          location.reload(); // Simple refresh to update the history
        }

      } catch (error) {
        console.error('Error saving lesson:', error);
        alert('❌ שגיאה בשמירת השינויים: ' + error.message);
      }
    };
  };

  window.closeEditLessonModal = function() {
    document.getElementById('editLessonModal').classList.remove('active');
  };

  // Delete lesson functionality
  window.confirmDeleteLesson = function(lessonId, title) {
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.id = 'deleteConfirmModal';
    modal.style.cssText = `
      position: fixed; top: 0; left: 0; width: 100%; height: 100%; 
      background: rgba(0,0,0,0.6); display: flex; align-items: center; 
      justify-content: center; z-index: 10000;
    `;
    
    modal.innerHTML = `
      <div style="background: white; padding: 30px; border-radius: 15px; max-width: 450px; width: 90%; box-shadow: 0 15px 35px rgba(0,0,0,0.3);">
        <div style="text-align: center; margin-bottom: 25px;">
          <div style="background: #FED7D7; width: 80px; height: 80px; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 15px auto;">
            <i class="fas fa-trash" style="font-size: 35px; color: #E53E3E;"></i>
          </div>
          <h3 style="margin: 0 0 10px 0; color: #2D3748;">⚠️ מחיקת מערך שיעור</h3>
          <p style="color: #718096; margin: 0;">פעולה זו בלתי הפיכה!</p>
        </div>
        
        <div style="background: #FFF5F5; padding: 15px; border-radius: 8px; margin-bottom: 25px; border-right: 4px solid #E53E3E;">
          <p style="margin: 0; color: #2D3748;"><strong>מערך שיעור:</strong> ${title}</p>
          <p style="margin: 8px 0 0 0; color: #718096; font-size: 14px;">האם אתה בטוח שברצונך למחוק מערך שיעור זה?</p>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
          <button id="confirmDeleteBtn" data-lesson-id="${lessonId}"
                  style="background: linear-gradient(135deg, #E53E3E, #FC8181); color: white; border: none; padding: 15px; border-radius: 8px; font-weight: 600; cursor: pointer;">
            <i class="fas fa-trash" style="margin-left: 8px;"></i>
            כן, מחק
          </button>
          <button id="cancelDeleteBtn"
                  style="background: #718096; color: white; border: none; padding: 15px; border-radius: 8px; font-weight: 600; cursor: pointer;">
            <i class="fas fa-times" style="margin-left: 8px;"></i>
            ביטול
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    // Add event listeners
    const confirmBtn = modal.querySelector('#confirmDeleteBtn');
    const cancelBtn = modal.querySelector('#cancelDeleteBtn');

    confirmBtn.addEventListener('click', function() {
      const lessonId = this.getAttribute('data-lesson-id');
      deleteLesson(parseInt(lessonId));
    });

    cancelBtn.addEventListener('click', function() {
      const modal = document.getElementById('deleteConfirmModal');
      if (modal && modal.parentNode) {
        modal.parentNode.removeChild(modal);
      }
    });

    // Close on backdrop click
    modal.addEventListener('click', function(e) {
      if (e.target === modal) {
        if (modal && modal.parentNode) {
          modal.parentNode.removeChild(modal);
        }
      }
    });
  };

  // Global delete function
  window.deleteLesson = async function(lessonId) {
    try {
      // Remove confirmation modal safely
      const modal = document.querySelector('.modal-backdrop');
      if (modal && modal.parentNode) {
        modal.parentNode.removeChild(modal);
      }

      // Show loading state
      const loadingNotification = showLoadingNotification('מוחק מערך שיעור...');

      const response = await fetch(`/api/lesson-plans/${lessonId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' }
      });

      // Remove loading notification
      if (loadingNotification && loadingNotification.parentNode) {
        loadingNotification.parentNode.removeChild(loadingNotification);
      }

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'שגיאה במחיקת מערך השיעור');
      }

      // Show success notification
      showSuccessNotification('🗑️ מערך השיעור נמחק בהצלחה!');

      // Close any open modals
      const fullViewModal = document.getElementById('fullViewModal');
      if (fullViewModal) {
        fullViewModal.classList.remove('active');
      }

      // Refresh history if modal is open
      const historyModal = document.getElementById('historyModal');
      if (historyModal && historyModal.classList.contains('active')) {
        // Refresh the history list
        setTimeout(() => {
          window.location.reload();
        }, 1500);
      }

    } catch (error) {
      console.error('Error deleting lesson:', error);
      showErrorNotification('❌ שגיאה במחיקת מערך השיעור: ' + error.message);
    }
  };

  function showLoadingNotification(message) {
    const notification = document.createElement('div');
    notification.id = 'loadingNotification';
    notification.style.cssText = `
      position: fixed; top: 20px; right: 20px; background: linear-gradient(135deg, #4299e1, #63b3ed);
      color: white; padding: 15px 25px; border-radius: 12px; z-index: 10000;
      box-shadow: 0 8px 25px rgba(66, 153, 225, 0.3); font-weight: 600;
      animation: slideInRight 0.3s ease-out;
    `;
    notification.innerHTML = `
      <i class="fas fa-spinner fa-spin" style="margin-left: 8px;"></i>
      ${message}
    `;
    
    document.body.appendChild(notification);
    return notification;
  }

  function showErrorNotification(message) {
    const notification = document.createElement('div');
    notification.style.cssText = `
      position: fixed; top: 20px; right: 20px; background: linear-gradient(135deg, #E53E3E, #FC8181);
      color: white; padding: 15px 25px; border-radius: 12px; z-index: 10000;
      box-shadow: 0 8px 25px rgba(229, 62, 62, 0.3); font-weight: 600;
      animation: slideInRight 0.3s ease-out;
    `;
    notification.innerHTML = `
      <i class="fas fa-exclamation-triangle" style="margin-left: 8px;"></i>
      ${message}
    `;
    
    document.body.appendChild(notification);
    setTimeout(() => {
      if (notification && notification.parentNode) {
        notification.style.animation = 'slideInRight 0.3s ease-out reverse';
        setTimeout(() => {
          if (notification && notification.parentNode) {
            notification.parentNode.removeChild(notification);
          }
        }, 300);
      }
    }, 4000);
  }

  // Function to use lesson as template
  function useAsTemplate(lessonContent) {
    console.log('useAsTemplate called with content length:', lessonContent?.length || 'undefined');
    
    if (!lessonContent) {
      console.error('No lesson content provided to useAsTemplate');
      alert('אין תוכן למערך השיעור');
      return;
    }
    
    // Display the content exactly like a fresh AI response
    const resultDiv = document.getElementById('result');
    const loadingDiv = document.getElementById('loading');
    const errorDiv = document.getElementById('error');
    
    console.log('Found elements:', { resultDiv, loadingDiv, errorDiv });
    
    if (!resultDiv) {
      console.error('Result div not found');
      alert('שגיאה: לא נמצא אלמנט התוצאה');
      return;
    }
    
    // Hide loading and error states
    if (loadingDiv) loadingDiv.classList.remove('visible');
    if (errorDiv) errorDiv.classList.remove('visible');
    
    // Display the lesson content as AI response
    resultDiv.innerHTML = lessonContent;
    resultDiv.classList.add('visible');
    console.log('Content displayed in result div');
    
    // Store as the last AI response
    lastAIText = lessonContent;
    console.log('Stored as lastAIText');
    
    // Show post actions (save and download)
    const postActions = document.getElementById('postActions');
    if (postActions) {
      postActions.style.display = 'block';
      console.log('Post actions shown');
    } else {
      console.warn('Post actions element not found');
    }
    
    // Create edit section if it doesn't exist
    let editSection = document.getElementById('editSection');
    if (!editSection) {
      console.log('Creating edit section');
      createEditSection();
    } else {
      console.log('Edit section already exists');
    }
    
    // Scroll to result
    resultDiv.scrollIntoView({ behavior: 'smooth' });
    console.log('Scrolled to result');
    
    console.log('useAsTemplate completed successfully');
    
    // Show success message
    setTimeout(() => {
      const notification = document.createElement('div');
      notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: linear-gradient(135deg, #4CAF50, #66BB6A);
        color: white;
        padding: 15px 25px;
        border-radius: 12px;
        box-shadow: 0 8px 25px rgba(76, 175, 80, 0.3);
        z-index: 10000;
        font-weight: 600;
        animation: slideInRight 0.3s ease-out;
      `;
      notification.innerHTML = `
        <i class="fas fa-check-circle" style="margin-left: 8px;"></i>
        התבנית נטענה בהצלחה! ניתן לערוך ולשלוח ל-AI
      `;
      
      // Add animation keyframes
      if (!document.querySelector('#slideInRightStyle')) {
        const style = document.createElement('style');
        style.id = 'slideInRightStyle';
        style.textContent = `
          @keyframes slideInRight {
            from { transform: translateX(100%); opacity: 0; }
            to { transform: translateX(0); opacity: 1; }
          }
        `;
        document.head.appendChild(style);
      }
      
      document.body.appendChild(notification);
      
      // Remove notification after 3 seconds
      setTimeout(() => {
        notification.style.animation = 'slideInRight 0.3s ease-out reverse';
        setTimeout(() => {
          notification.remove();
        }, 300);
      }, 3000);
    }, 100);
  }

  // Function to export lesson as PDF
  async function exportLessonPdf(lesson) {
    try {
      // Create a temporary container with the full content
      const tempDiv = document.createElement('div');
      tempDiv.style.cssText = `
        position: absolute;
        top: -9999px;
        left: -9999px;
        width: 800px;
        background: white;
        padding: 40px;
        font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
        line-height: 1.6;
        color: #333;
        box-sizing: border-box;
      `;
      
      // Copy the content with proper formatting
      tempDiv.innerHTML = `
        <div style="text-align: center; margin-bottom: 30px;">
          <h1 style="color: #2D3748; margin: 0; font-size: 28px;">${lesson.title || 'מערך שיעור'}</h1>
          <p style="color: #718096; margin: 10px 0 0 0; font-size: 16px;">${new Date().toLocaleDateString('he-IL')}</p>
        </div>
        <div style="font-size: 16px; line-height: 1.8;">
          ${lesson.lesson_content.replace(/\n/g, '<br>')}
        </div>
      `;
      
      document.body.appendChild(tempDiv);
      
      const canvas = await html2canvas(tempDiv, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        allowTaint: false,
        width: 800,
        height: tempDiv.scrollHeight,
        scrollX: 0,
        scrollY: 0
      });

      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 40;
      const contentW = pageW - margin * 2;
      const contentH = pageH - margin * 2;
      
      // Calculate the scaling to fit the content properly
      const scaleX = contentW / canvas.width;
      const scaleY = contentH / canvas.height;
      const scale = Math.min(scaleX, scaleY);
      
      const scaledW = canvas.width * scale;
      const scaledH = canvas.height * scale;
      
      // If content is too tall for one page, split it
      if (scaledH > contentH) {
        const pageContentH = contentH / scale;
        let y = 0;
        let pageNum = 0;
        
        while (y < canvas.height) {
          if (pageNum > 0) pdf.addPage();
          
          const sliceH = Math.min(pageContentH, canvas.height - y);
          const slice = document.createElement('canvas');
          slice.width = canvas.width;
          slice.height = sliceH;
          slice.getContext('2d').drawImage(canvas, 0, y, canvas.width, sliceH, 0, 0, canvas.width, sliceH);
          
          const img = slice.toDataURL('image/png');
          pdf.addImage(img, 'PNG', margin, margin, scaledW, sliceH * scale);
          
          y += sliceH;
          pageNum++;
        }
      } else {
        // Content fits on one page
        const img = canvas.toDataURL('image/png');
        const x = margin + (contentW - scaledW) / 2; // Center horizontally
        pdf.addImage(img, 'PNG', x, margin, scaledW, scaledH);
      }

      const filename = lesson.title ? `${lesson.title}.pdf` : `lesson-${lesson.id}.pdf`;
      pdf.save(filename);
      
      // Clean up
      document.body.removeChild(tempDiv);
      
    } catch (error) {
      console.error('Error exporting PDF:', error);
      alert('שגיאה בייצוא PDF');
    }
  }

  // Close modals when clicking backdrop
  document.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal-backdrop')) {
      const modal = e.target.closest('.modal');
      if (modal) {
        modal.classList.remove('active');
      }
    }
  });
});
